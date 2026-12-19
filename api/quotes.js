// EagleViewFX quotes: one cached serverless call for every symbol.
// Source: Yahoo Finance chart API (free, no key). Edge-cached per period
// so visitor count never multiplies upstream requests. Periods mirror
// EagleView: 1D, 1W, 1M, 3M, 1Y. Every payload also carries 1D and 1W
// change for the screener, reusing the period fetch where it overlaps.
// Detail multi-timeframe: /api/quotes?symbol=EURUSD returns that one
// symbol across all five periods, cached longer.
const SYMBOLS = [
  ["SPX", "^GSPC"], ["NDX", "^IXIC"], ["BTC", "BTC-USD"],
  ["DXY", "DX-Y.NYB"], ["WTI", "CL=F"], ["GOLD", "GC=F"],
  ["AUDJPY", "AUDJPY=X"], ["AUDUSD", "AUDUSD=X"], ["EURGBP", "EURGBP=X"],
  ["EURJPY", "EURJPY=X"], ["GBPJPY", "GBPJPY=X"], ["GBPUSD", "GBPUSD=X"],
  ["USDJPY", "USDJPY=X"], ["EURUSD", "EURUSD=X"], ["USDCAD", "USDCAD=X"],
];
const PERIODS = {
  "1D": ["1d", "15m", 60],
  "1W": ["5d", "60m", 300],
  "1M": ["1mo", "1d", 900],
  "3M": ["3mo", "1d", 900],
  "1Y": ["1y", "1wk", 3600],
};

async function one(key, symbol, period) {
  const [range, interval] = PERIODS[period];
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(symbol) + "?range=" + range + "&interval=" + interval;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(symbol + " " + r.status);
  const d = await r.json();
  const res = d.chart.result[0];
  const m = res.meta;
  const q = res.indicators.quote[0];
  const stamps = res.timestamp || [];
  const points = (q.close || [])
    .map((v, i) => [stamps[i] || null, v, (q.high || [])[i], (q.low || [])[i]])
    .filter(p => p[1] != null);
  const closes = points.map(p => p[1]);
  const step = Math.max(1, Math.ceil(points.length / 48));
  const sampled = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const price = m.regularMarketPrice;
  // 1D change against previous close (EagleView convention), longer
  // periods against the first close in the period.
  const prev = period === "1D" ? m.chartPreviousClose : (closes[0] ?? m.chartPreviousClose);
  const highs = points.map(p => p[2]).filter(v => v != null);
  const lows = points.map(p => p[3]).filter(v => v != null);
  const high = highs.length ? Math.max(...highs) : (m.regularMarketDayHigh ?? null);
  const low = lows.length ? Math.min(...lows) : (m.regularMarketDayLow ?? null);
  // Average true range proxy from bar ranges, as percent of price.
  const ranges = points.filter(p => p[2] != null && p[3] != null).map(p => p[2] - p[3]);
  const atr = ranges.length ? ranges.reduce((a, b) => a + b, 0) / ranges.length : null;
  return [key, {
    price, prev,
    change: +(price - prev).toFixed(5),
    changePct: +(((price - prev) / prev) * 100).toFixed(3),
    high, low,
    rangePct: high != null && low != null && price ? +(((high - low) / price) * 100).toFixed(3) : null,
    atrPct: atr != null && price ? +((atr / price) * 100).toFixed(3) : null,
    time: m.regularMarketTime,
    spark: sampled.map(p => +p[1].toFixed(5)),
    sparkTimes: sampled.map(p => p[0]),
  }];
}

export default async function handler(req, res) {
  const symbolKey = req.query?.symbol;
  if (symbolKey) {
    const found = SYMBOLS.find(([k]) => k === symbolKey);
    if (!found) { res.status(400).json({ error: "unknown symbol" }); return; }
    const settled = await Promise.allSettled(
      Object.keys(PERIODS).map(p => one(found[0], found[1], p).then(([, q]) => [p, q])));
    const periods = {};
    for (const s of settled) if (s.status === "fulfilled") {
      const [p, q] = s.value;
      periods[p] = { changePct: q.changePct, price: q.price, high: q.high, low: q.low };
    }
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(Object.keys(periods).length ? 200 : 502)
      .json({ symbol: symbolKey, updated: Math.floor(Date.now() / 1000), periods });
    return;
  }

  const period = PERIODS[req.query?.period] ? req.query.period : "1D";
  const ttl = PERIODS[period][2];
  // Main period for every symbol, plus 1D and 1W for screener columns,
  // skipping whichever the main period already covers.
  const extra = ["1D", "1W"].filter(p => p !== period);
  const jobs = [];
  for (const [k, s] of SYMBOLS) {
    jobs.push(one(k, s, period).then(([, q]) => [k, period, q]));
    for (const p of extra) jobs.push(one(k, s, p).then(([, q]) => [k, p, q]));
  }
  const settled = await Promise.allSettled(jobs);
  const quotes = {};
  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    const [k, p, q] = s.value;
    if (p === period) quotes[k] = { ...(quotes[k] || {}), ...q };
    else quotes[k] = { ...(quotes[k] || {}), ["pct" + p]: q.changePct };
  }
  for (const k of Object.keys(quotes)) {
    if (period === "1D") quotes[k].pct1D = quotes[k].changePct;
    if (period === "1W") quotes[k].pct1W = quotes[k].changePct;
  }
  const ok = Object.values(quotes).filter(q => q.price != null).length;
  res.setHeader("Cache-Control", "public, s-maxage=" + ttl + ", stale-while-revalidate=300");
  res.status(ok ? 200 : 502)
    .json({ updated: Math.floor(Date.now() / 1000), period, quotes });
}
