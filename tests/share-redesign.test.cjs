const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const cache={}
const { load } = require('./load.cjs')
const share=load('lib/shareSnapshot.ts'),sector=load('lib/sectorSnapshot.ts'),history=load('lib/history.ts'),types=load('lib/types.ts')
function recorder(){const text=[],gradients=[],translations=[];const target={font:''};const ctx=new Proxy(target,{get:(o,k)=>k==='translate'?(...args)=>translations.push(args):k==='measureText'?s=>({width:s.length*parseFloat(o.font.replace(/^\d+ /,''))*.5}):k==='fillText'?(s,x,y,max)=>text.push({s,x,y,max,font:o.font,color:o.fillStyle,width:s.length*parseFloat(o.font.replace(/^\d+ /,''))*.5}):k==='createLinearGradient'?(...args)=>{gradients.push(args);return {addColorStop(){}}}:k==='createRadialGradient'?()=>({addColorStop(){}}):k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});return {ctx,text,gradients,translations}}
test('real signed bar geometry is linear with no minimum-height invention, even extreme ratios',()=>{
 for(const values of [[1,4,-2,0,10000,null,200,-10000],[1e308,-1e308,1,0,null,2,3,4],Array(8).fill(null)]){
 const r=recorder();sector.drawBars(r.ctx,share.LIGHT,'#123456',values.map((value,i)=>({value,label:sector.SECTOR_PERIODS[i],selected:i===0})),{x:72,y:420,w:936,h:496},true)
 const numeric=values.filter(v=>v!==null), heights=r.gradients.map(g=>Math.abs(g[3]-g[1]));const mag=Math.max(1,...numeric.map(Math.abs));const span=Math.max(0,...numeric.map(v=>v/mag))-Math.min(0,...numeric.map(v=>v/mag))||1
 numeric.forEach((v,i)=>assert.ok(Math.abs(heights[i]-Math.abs(v/mag)/span*278)<1e-8))
 for(const t of r.text.filter(t=>/%|N\/A/.test(t.s)))assert.ok(t.y>420&&t.y<820,JSON.stringify(t))
 assert.equal(r.text.filter(t=>/%|N\/A/.test(t.s)).length,8)
 }
})
test('share time is New York (EST/EDT), whatever the market zone, including across midnight',async()=>{
 const cases=[['2026-03-08T06:59:00Z','Mar 8, 2026 at 1:59 AM EST'],['2026-03-08T07:00:00Z','Mar 8, 2026 at 3:00 AM EDT'],['2026-11-01T05:59:00Z','Nov 1, 2026 at 1:59 AM EDT'],['2026-11-01T06:00:00Z','Nov 1, 2026 at 1:00 AM EST'],['2026-07-22T14:35:00Z','Jul 22, 2026 at 10:35 AM EDT'],['2026-12-07T23:30:00Z','Dec 7, 2026 at 6:30 PM EST']]
 global.Path2D=class{};try{for(const [instant,stamp]of cases){assert.equal(share.formatShareStamp(new Date(instant)),stamp);const r=recorder();global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};const t=Date.parse(instant)/1000;const h={points:[[t-120,100],[t-60,101],[t,102]],timezone:'Asia/Tokyo',range:'1D',price:102,previousClose:100};const before=JSON.stringify(h);await share.renderSnapshot({ticker:'EURUSD',company:'Fixture',sector:'Fixture',history:h,range:'1D',theme:'light',perf:[],date:new Date(),fallbackPrice:102});assert.equal(JSON.stringify(h),before);assert.ok(r.text.some(t=>t.s===stamp));assert.ok(!r.text.some(t=>t.y<200&&t.s===stamp.split(' at ')[0]));const axis=r.text.filter(t=>t.y===1070);assert.equal(axis.length,3);assert.equal(axis[2].s,new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}).format(new Date(instant)))}
 const r=recorder();global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};await share.renderSnapshot({ticker:'EURUSD',company:'Fixture',sector:'Fixture',history:null,range:'1D',theme:'dark',perf:[],date:new Date(),fallbackPrice:null});assert.equal(r.text.filter(t=>t.s==='Timestamp unavailable').length,1)
 }finally{delete global.document;delete global.Path2D}
})
test('exchange YTD boundaries remain in the exchange zone, not the display zone',()=>{
 const times=['2025-12-31T14:00Z','2025-12-31T16:00Z','2026-07-01T06:00Z'].map(s=>Date.parse(s)/1000)
 const result=history.parseYahooChart({chart:{result:[{timestamp:times,indicators:{quote:[{close:[80,100,120]}]},meta:{symbol:'TEST',currency:'USD',exchangeTimezoneName:'Asia/Tokyo'}}]}},'TEST','YTD',240,Date.parse('2026-07-02T12:00Z'))
 assert.equal(result.previousClose,80);assert.equal(result.points[0][0],times[1]);assert.equal(history.computeChange(result).pct,50)
})
test('pair card drawing keeps quote precision, pip change, header bounds and isolated chart dates',async()=>{
 global.Path2D=class{};
 try{for(const [ticker,price,baseline,amount] of [['EURUSD',1.08523,1.08,'+52.3 pips'],['EURUSD',1.08,1.0852,'−52.0 pips'],['USDJPY',150.123,149.5,'+62.3 pips'],['USDJPY',150,150,'0.0 pips'],['GBPJPY',191.4,190.2,'+120 pips']]){
 const r=recorder();global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};
 const t=Date.parse('2026-07-22T14:35:00Z')/1000;
 await share.renderSnapshot({ticker,company:'Very long pair name '.repeat(12),sector:'Very long currency name '.repeat(12),history:{points:[[t-120,baseline],[t-60,price*1.01],[t,price]],price,previousClose:baseline,range:'1D',timezone:'Asia/Tokyo'},range:'1D',theme:'light',perf:[],fallbackPrice:null,date:new Date()});
 assert.equal(r.translations[0][0],962);assert.ok(r.translations[0][1]>72&&r.translations[0][1]<100);
 assert.ok(r.text.some(t=>t.s.startsWith(amount+'  ·')),amount+' in '+JSON.stringify(r.text.map(t=>t.s).filter(s=>/pips/.test(s))));
 const header=r.text.filter(t=>t.y===104);assert.equal(header.length,2);assert.ok(header[0].x+header[0].width<header[1].x);assert.ok(header[1].x+header[1].width<=938);
 const headline=r.text.find(t=>t.y>232&&t.y<340&&/^\d/.test(t.s));assert.ok(headline);assert.equal(headline.s,types.formatPrice(price,ticker));assert.match(headline.font,/132px/);
 assert.ok(r.text.filter(t=>/^(High|Low) /.test(t.s)).every(t=>t.y>476&&t.y<1024));
 assert.equal(r.text.filter(t=>t.y===1070).length,3);assert.ok(r.text.some(t=>t.y===1308&&t.s==='Jul 22, 2026 at 10:35 AM EDT'));
 assert.ok(!r.text.some(t=>/High close|Low close|EAGLEVIEW|https:|\$/.test(t.s)));
 }}finally{delete global.document;delete global.Path2D}
})
test('empty asset history preserves unavailable source time without crashing',async()=>{
 const r=recorder();global.Path2D=class{};global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};
 try{await share.renderSnapshot({ticker:'EMPTY',company:'Empty',sector:'Test',history:{points:[],price:null,range:'1D'},range:'1D',theme:'dark',perf:[],fallbackPrice:null,date:new Date()});assert.ok(r.text.some(t=>t.s==='Timestamp unavailable'&&t.y===1308));assert.ok(r.text.some(t=>t.s==='Price chart unavailable'));}finally{delete global.document;delete global.Path2D}
})

test('hierarchy actual drawing: pair quote precision, hero fit, pair name and no currency sign',async()=>{
 global.Path2D=class{};
 try{for(const [ticker,price] of [['EURUSD',1.08523],['USDJPY',150.123],['GBPJPY',191.4],['EURGBP',0.85432]])for(const theme of ['light','dark']){
 const r=recorder();global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};
 const t=Date.parse('2026-07-22T14:35Z')/1000, company='Euro / British Pound with a rather long descriptive name that must still fit';
 const values=[price*1.01,price*0.98,price];
 await share.renderSnapshot({ticker,company,sector:'Euro',range:'1D',theme,perf:[],fallbackPrice:null,date:new Date(),history:{range:'1D',price,previousClose:price,points:values.map((v,i)=>[t-120+i*60,v])}});
 const expected=types.formatPrice(price,ticker);
 assert.equal(expected.replace(/\d/g,'').length,1);assert.equal(expected.split('.')[1].length,ticker.endsWith('JPY')?3:5);
 const hero=r.text.find(t=>t.s===expected&&t.y>230&&t.y<340);assert.ok(hero,expected);assert.ok(hero.x+hero.width<=1008.01,JSON.stringify(hero));
 assert.ok(!r.text.some(t=>t.s==='$'));
 const co=r.text.find(t=>t.y===204);assert.match(co.font,/^600 /);assert.ok(parseFloat(co.font.split(' ')[1])<=44);assert.match(co.color,/,0.74\)$/);
 assert.ok(r.text.some(t=>t.s==='High '+types.formatPrice(values[0],ticker)));
 assert.ok(r.text.some(t=>t.s==='Low '+types.formatPrice(values[1],ticker)));
 assert.ok(r.text.some(t=>t.s.startsWith('0.0 pips  ·')));
 }
 for(const price of [null,0,-1,NaN,Infinity]){const r=recorder();global.document={createElement:()=>({getContext:()=>r.ctx,toBlob:cb=>cb(new Blob())})};await share.renderSnapshot({ticker:'EURUSD',company:'Short',sector:'Test',range:'1D',theme:'light',perf:[],fallbackPrice:price,history:null,date:new Date()});assert.ok(r.text.some(t=>t.s==='—'));assert.ok(!r.text.some(t=>t.s==='$'));}
 }finally{delete global.document;delete global.Path2D}
})
