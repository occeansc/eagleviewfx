// EagleViewFX quotes: one cached serverless call for every symbol.
// Source: Yahoo Finance chart API (free, no key). Edge-cached 60s so
// visitor count never multiplies upstream requests.
const SYMBOLS = [
  ["SPX", "^GSPC"], ["NDX", "^IXIC"], ["BTC", "BTC-USD"],
  ["DXY", "DX-Y.NYB"], ["WTI", "CL=F"], ["GOLD", "GC=F"],
  ["AUDJPY", "AUDJPY=X"], ["AUDUSD", "AUDUSD=X"], ["EURGBP", "EURGBP=X"],
  ["EURJPY", "EURJPY=X"], ["GBPJPY", "GBPJPY=X"], ["GBPUSD", "GBPUSD=X"],
  ["USDJPY", "USDJPY=X"], ["EURUSD", "EURUSD=X"], ["USDCAD", "USDCAD=X"],
];

async function one(key, symbol) {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(symbol) + "?range=1d&interval=15m";
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(symbol + " " + r.status);
  const d = await r.json();
  const res = d.chart.result[0];
  const m = res.meta;
  const closes = (res.indicators.quote[0].close || []).filter(v => v != null);
  const step = Math.max(1, Math.floor(closes.length / 32));
  const spark = closes.filter((_, i) => i % step === 0).map(v => +v.toFixed(5));
  const price = m.regularMarketPrice;
  const prev = m.chartPreviousClose;
  return [key, {
    price, prev,
    change: +(price - prev).toFixed(5),
    changePct: +(((price - prev) / prev) * 100).toFixed(3),
    high: m.regularMarketDayHigh ?? null,
    low: m.regularMarketDayLow ?? null,
    time: m.regularMarketTime,
    spark,
  }];
}

export default async function handler(req, res) {
  const settled = await Promise.allSettled(SYMBOLS.map(([k, s]) => one(k, s)));
  const quotes = {};
  let ok = 0;
  for (const s of settled) if (s.status === "fulfilled") { quotes[s.value[0]] = s.value[1]; ok++; }
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  res.status(ok ? 200 : 502).json({ updated: Math.floor(Date.now() / 1000), quotes });
}
