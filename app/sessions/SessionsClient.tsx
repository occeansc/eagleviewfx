'use client'
import { useEffect, useState } from 'react'
import { CalendarIcon, SunIcon, MoonIcon } from '@/components/Icons'

// Sessions in the Earnings layout: grouped cards, same glass surface.
const SESSIONS = [
  { name:'Sydney', city:'Sydney', tz:'Australia/Sydney', open:8, close:17, pairs:'AUDJPY · AUDUSD' },
  { name:'Tokyo', city:'Tokyo', tz:'Asia/Tokyo', open:9, close:18, pairs:'USDJPY · EURJPY · GBPJPY · AUDJPY' },
  { name:'London', city:'London', tz:'Europe/London', open:8, close:17, pairs:'EURGBP · GBPUSD · EURUSD' },
  { name:'New York', city:'New York', tz:'America/New_York', open:8, close:17, pairs:'EURUSD · GBPUSD · USDCAD · AUDUSD' },
]
function localHour(tz:string, d:Date){ return Number(new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'numeric',hour12:false}).format(d))%24 }
function lagosTime(tz:string, hour:number, d:Date){
  // Lagos time when it is `hour` in tz today, via offset difference
  const fmt=(zone:string)=>new Date(d.toLocaleString('en-US',{timeZone:zone})).getTime()
  const diff=fmt(tz)-fmt('Africa/Lagos')
  const target=new Date(d); target.setHours(hour,0,0,0)
  return new Date(target.getTime()-diff).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
}
export default function SessionsClient(){
  const [now,setNow]=useState<Date|null>(null)
  useEffect(()=>{setNow(new Date());const id=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(id)},[])
  const weekend=now? [0,6].includes(new Date(now.toLocaleString('en-US',{timeZone:'Africa/Lagos'})).getDay()):false
  const rows=SESSIONS.map(s=>{
    const h=now?localHour(s.tz,now):-1
    const open=!!now&&!weekend&&h>=s.open&&h<s.close
    return {...s,open,opens:now?lagosTime(s.tz,s.open,now):'—',closes:now?lagosTime(s.tz,s.close,now):'—'}
  })
  const overlap=rows[2].open&&rows[3].open
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-5 pb-8 sm:py-6">
      <div className="mb-5 sm:mb-6 pr-14 sm:pr-0">
        <h2 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">Sessions</h2>
        <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-0.5">
          {weekend?'Weekend, markets closed':overlap?'London and New York overlap, peak liquidity':'Trading sessions, Lagos time'}
        </p>
      </div>
      <div className="rounded-[18px] overflow-hidden divide-y divide-slate-50 dark:divide-white/5" style={{background:'var(--bg-surface-1)',border:'1px solid var(--border-subtle)',boxShadow:'var(--shadow-glass)'}}>
        {rows.map(s=>(
          <div key={s.name} className="flex items-center gap-3 px-4 py-3">
            <span className="font-mono text-[11px] font-bold px-1.5 py-1 rounded-[8px] bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-white/20 shrink-0">{s.name.slice(0,3).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{s.name}</p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{s.opens} to {s.closes} Lagos · {s.pairs}</p>
            </div>
            {s.open
              ? <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/50 dark:border-amber-500/25 px-2 py-1 rounded-full shrink-0"><SunIcon size={9}/> OPEN</span>
              : <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-200/50 dark:border-sky-500/25 px-2 py-1 rounded-full shrink-0"><MoonIcon size={9}/> CLOSED</span>}
          </div>
        ))}
      </div>
      <div className="mt-6 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
        <span>EagleViewFX v3.0.0</span>
        <span className="flex items-center gap-1"><CalendarIcon size={10}/> Lagos time</span>
      </div>
    </div>
  )
}
