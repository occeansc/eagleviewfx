// EagleViewFX quotes: one cached serverless call for every symbol.
// Source: Yahoo Finance chart API (free, no key). Edge-cached so visitor
// count never multiplies upstream requests. Range mirrors EagleView's
// timeframe selector: 1D, 1W, 1M, 3M, 1Y.
const SYMBOLS = [
  ["SPX", "^GSPC"], ["NDX", "^IXIC"], ["BTC", "BTC-USD"],
  ["DXY", "DX-Y.NYB"], ["WTI", "CL=F"], ["GOLD", "GC=F"],
  ["AUDJPY", "AUDJPY=X"], ["AUDUSD", "AUDUSD=X"], ["EURGBP", "EURGBP=X"],
  ["EURJPY", "EURJPY=X"], ["GBPJPY", "GBPJPY=X"], ["GBPUSD", "GBPUSD=X"],
  ["USDJPY", "USDJPY=X"], ["EURUSD", "EURUSD=X"], ["USDCAD", "USDCAD=X"],
];
const RANGES = {
  "1d": ["1d", "15m", 60],
  "5d": ["5d", "60m", 300],
  "1mo": ["1mo", "1d", 900],
  "3mo": ["3mo", "1d", 900],
  "1y": ["1y", "1wk", 3600],
};

async function one(key, symbol, range, interval) {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(symbol) + "?range=" + range + "&interval=" + interval;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(symbol + " " + r.status);
  const d = await r.json();
  const res = d.chart.result[0];
  const m = res.meta;
  const q = res.indicators.quote[0];
  const closes = (q.close || []).filter(v => v != null);
  const step = Math.max(1, Math.ceil(closes.length / 40));
  const spark = closes.filter((_, i) => i % step === 0 || i === closes.length - 1).map(v => +v.toFixed(5));
  const price = m.regularMarketPrice;
  // For 1D, change is against previous close (EagleView convention).
  // For longer ranges, against the first close in the period.
  const prev = range === "1d" ? m.chartPreviousClose : (closes[0] ?? m.chartPreviousClose);
  const highs = (q.high || []).filter(v => v != null);
  const lows = (q.low || []).filter(v => v != null);
  return [key, {
    price, prev,
    change: +(price - prev).toFixed(5),
    changePct: +(((price - prev) / prev) * 100).toFixed(3),
    high: highs.length ? Math.max(...highs, m.regularMarketDayHigh ?? -Infinity) : (m.regularMarketDayHigh ?? null),
    low: lows.length ? Math.min(...lows, m.regularMarketDayLow ?? Infinity) : (m.regularMarketDayLow ?? null),
    time: m.regularMarketTime,
    spark,
  }];
}

export default async function handler(req, res) {
  const key = RANGES[req.query?.range] ? req.query.range : "1d";
  const [range, interval, ttl] = RANGES[key];
  const settled = await Promise.allSettled(SYMBOLS.map(([k, s]) => one(k, s, range, interval)));
  const quotes = {};
  let ok = 0;
  for (const s of settled) if (s.status === "fulfilled") { quotes[s.value[0]] = s.value[1]; ok++; }
  res.setHeader("Cache-Control", "public, s-maxage=" + ttl + ", stale-while-revalidate=300");
  res.status(ok ? 200 : 502).json({ updated: Math.floor(Date.now() / 1000), range: key, quotes });
}
