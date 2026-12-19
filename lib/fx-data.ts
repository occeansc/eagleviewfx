import type { Sector, SectorHolding, Benchmark, SectorSnapshot, Period } from './types'

// EagleViewFX content model, EagleView shapes unchanged:
// sectors = currency strength groups, holdings = pairs, benchmarks = market pulse.
export const PAIRS = [
  ['AUDJPY','Australian Dollar / Japanese Yen'],['AUDUSD','Australian Dollar / U.S. Dollar'],
  ['EURGBP','Euro / British Pound'],['EURJPY','Euro / Japanese Yen'],
  ['GBPJPY','British Pound / Japanese Yen'],['GBPUSD','British Pound / U.S. Dollar'],
  ['USDJPY','U.S. Dollar / Japanese Yen'],['EURUSD','Euro / U.S. Dollar'],
  ['USDCAD','U.S. Dollar / Canadian Dollar'],
] as const
export const CURRENCIES = [
  ['USD','U.S. Dollar'],['EUR','Euro'],['GBP','British Pound'],
  ['JPY','Japanese Yen'],['AUD','Australian Dollar'],['CAD','Canadian Dollar'],
] as const
export const PULSE = [
  ['^GSPC','S&P 500'],['^IXIC','Nasdaq'],['BTC-USD','BTC'],
  ['DX-Y.NYB','DXY'],['CL=F','WTI'],['GC=F','Gold'],
] as const
export const yahooSymbol = (t:string) => PAIRS.some(p=>p[0]===t) ? `${t}=X` : t

type Series = { ts:number[]; close:number[]; price:number }
const cache = new Map<string,{at:number;data:Series}>()
async function fetchSeries(symbol:string):Promise<Series|null>{
  const hit=cache.get(symbol); if(hit && Date.now()-hit.at<300_000) return hit.data
  for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
    try{
      const r=await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d`,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},next:{revalidate:300}})
      if(!r.ok) continue
      const j:any=await r.json(); const res=j?.chart?.result?.[0]; if(!res) continue
      const ts:number[]=[],close:number[]=[]
      ;(res.timestamp||[]).forEach((t:number,i:number)=>{const c=res.indicators?.quote?.[0]?.close?.[i]; if(typeof c==='number'&&c>0){ts.push(t);close.push(c)}})
      if(close.length<30) continue
      const data={ts,close,price:res.meta?.regularMarketPrice>0?res.meta.regularMarketPrice:close[close.length-1]}
      cache.set(symbol,{at:Date.now(),data}); return data
    }catch{}
  }
  return hit?.data ?? null
}
const PERIOD_DAYS:Record<string,number>={'1D':1,'1W':5,'1M':21,'3M':63,'6M':126,'1Y':252,'5Y':1260}
function pctAt(s:Series,period:Period,end=s.close.length-1):number|null{
  if(end<1) return null
  let base:number|undefined
  if(period==='YTD'){
    const y=new Date(s.ts[end]*1000).getUTCFullYear()
    for(let i=end;i>=0;i--){ if(new Date(s.ts[i]*1000).getUTCFullYear()<y){base=s.close[i];break} }
  } else base=s.close[Math.max(0,end-PERIOD_DAYS[period])]
  if(!base) return null
  const last=end===s.close.length-1?s.price:s.close[end]
  return (last/base-1)*100
}
const FIELDS:Record<Period,string>={'1D':'day_pct','1W':'week_pct','1M':'month_pct','3M':'quarter_pct','6M':'half_year_pct','YTD':'ytd_pct','1Y':'year_pct','5Y':'five_year_pct'}
const PERIOD_LIST=Object.keys(FIELDS) as Period[]
function periodValues(s:Series,end?:number){const o:any={};for(const p of PERIOD_LIST)o[FIELDS[p]]=pctAt(s,p,end);return o}

export async function getFxData(){
  const pairSeries=new Map<string,Series>()
  const pulseSeries=new Map<string,Series>()
  await Promise.all([
    ...PAIRS.map(async([t])=>{const s=await fetchSeries(`${t}=X`); if(s)pairSeries.set(t,s)}),
    ...PULSE.map(async([t])=>{const s=await fetchSeries(t); if(s)pulseSeries.set(t,s)}),
  ])
  const updated=new Date().toISOString()
  const benchmarks:Benchmark[]=PULSE.filter(([t])=>pulseSeries.has(t)).map(([t,name],i)=>({
    id:i+1,name,ticker:t,price:pulseSeries.get(t)!.price,updated_at:updated,...periodValues(pulseSeries.get(t)!)}))
  // holdings: each pair appears under both its currencies, signed for that currency in modal via sector_id
  const holdings:(SectorHolding&{sectors:{name:string}})[]=[]
  let hid=1
  CURRENCIES.forEach(([code,name],ci)=>{
    for(const [pair,pairName] of PAIRS){
      if(!pair.includes(code)) continue
      const s=pairSeries.get(pair); if(!s) continue
      const sign=pair.startsWith(code)?1:-1
      const vals:any={}; for(const p of PERIOD_LIST){const v=pctAt(s,p); vals[FIELDS[p]]=v===null?null:v*sign}
      holdings.push({id:hid++,sector_id:ci+1,ticker:pair,company_name:pairName,price:s.price,sectors:{name:`${code} · ${name}`},...vals})
    }
  })
  // currency strength = equal-weighted signed pair moves, as EagleView sectors
  const strengthAt=(code:string,period:Period,end?:number)=>{
    const vals:number[]=[]
    for(const [pair] of PAIRS){ if(!pair.includes(code))continue; const s=pairSeries.get(pair); if(!s)continue
      const v=pctAt(s,period,end===undefined?undefined:Math.min(end,s.close.length-1)); if(v!==null)vals.push(pair.startsWith(code)?v:-v)}
    return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null
  }
  const sectors:Sector[]=CURRENCIES.map(([code,name],ci)=>{
    const o:any={id:ci+1,name:`${code} · ${name}`,stock_count:holdings.filter(h=>h.sector_id===ci+1).length,updated_at:updated}
    for(const p of PERIOD_LIST){
      o[FIELDS[p]]=strengthAt(code,p)
      o[`prev_${FIELDS[p]}`]=strengthAt(code,p,99999) // replaced below
      const pairs=PAIRS.filter(([pair])=>pair.includes(code)&&pairSeries.has(pair))
      const pos=pairs.filter(([pair])=>{const v=pctAt(pairSeries.get(pair)!,p);return v!==null&&(pair.startsWith(code)?v:-v)>0}).length
      o[`breadth_${p.toLowerCase()}`]=pairs.length?pos/pairs.length*100:null
    }
    // prev = strength ending one session earlier (approx via each series length-2)
    for(const p of PERIOD_LIST){
      const vals:number[]=[]
      for(const [pair] of PAIRS){if(!pair.includes(code))continue;const s=pairSeries.get(pair);if(!s)continue
        const v=pctAt(s,p,s.close.length-2); if(v!==null)vals.push(pair.startsWith(code)?v:-v)}
      o[`prev_${FIELDS[p]}`]=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null
    }
    // streak: consecutive sessions strength day move same sign
    let streak=0; const today=strengthAt(code,'1D')
    if(today!==null&&today!==0){const dir=Math.sign(today)
      for(let back=1;back<60;back++){const vals:number[]=[]
        for(const [pair] of PAIRS){if(!pair.includes(code))continue;const s=pairSeries.get(pair);if(!s)continue
          const v=pctAt(s,'1D',s.close.length-back); if(v!==null)vals.push(pair.startsWith(code)?v:-v)}
        if(!vals.length)break; const m=vals.reduce((a,b)=>a+b,0)/vals.length
        if(Math.sign(m)!==dir)break; streak++}}
    o.streak=streak
    return o as Sector
  })
  // ranks + rank change vs previous session
  const RANK:Record<Period,string>={'1D':'day','1W':'week','1M':'month','3M':'quarter','6M':'half_year','YTD':'ytd','1Y':'year','5Y':'five_year'}
  for(const p of PERIOD_LIST){
    const sorted=[...sectors].sort((a,b)=>((b as any)[FIELDS[p]]??-Infinity)-((a as any)[FIELDS[p]]??-Infinity))
    sorted.forEach((s,i)=>{(s as any)[`${RANK[p]}_rank`]=i+1})
    const prevSorted=[...sectors].sort((a,b)=>((b as any)[`prev_${FIELDS[p]}`]??-Infinity)-((a as any)[`prev_${FIELDS[p]}`]??-Infinity))
    prevSorted.forEach((s,i)=>{(s as any)[`${RANK[p]}_rank_change`]=(i+1)-((s as any)[`${RANK[p]}_rank`])})
  }
  // snapshots for sparklines: YTD strength sampled through the year
  const snapshots:Record<number,SectorSnapshot[]>={}
  sectors.forEach((sec,ci)=>{
    const code=CURRENCIES[ci][0]; const ref=pairSeries.get(PAIRS.find(([p])=>p.includes(code))![0])
    snapshots[sec.id]=[]
    if(!ref) return
    const start=Math.max(0,ref.close.length-252)
    for(let i=start;i<ref.close.length;i+=5){
      snapshots[sec.id].push({sector_id:sec.id,ytd_pct:strengthAt(code,'YTD',i),week_pct:strengthAt(code,'1W',i),synced_at:new Date(ref.ts[i]*1000).toISOString()})
    }
  })
  return {sectors,benchmarks,holdings,snapshots}
}
