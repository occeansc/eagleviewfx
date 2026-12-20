// FX statistics computed from daily OHLC bars. Pure functions, no I/O, so they
// are exercised directly by the unit tests with offline fixtures.
import { pipSize, pairDecimals } from './fx-config'

export type Series = {
  ts: number[]       // bar timestamps, seconds
  high: number[]
  low: number[]
  close: number[]
  price: number      // latest quote
  asOf: number       // seconds, last quote time
}

export interface PairStats {
  symbol:           string
  pip:              number
  decimals:         number
  price:            number
  atr14Pips:        number | null   // Wilder ATR over completed sessions
  dayRangePips:     number | null   // latest bar high − low
  dayRangeOfAtr:    number | null   // dayRangePips / atr14Pips × 100
  range1mPips:      number | null   // highest high − lowest low over the last 21 sessions
  vol20d:           number | null   // annualised realised volatility, %
  ma20DistPct:      number | null   // price vs 20D / 50D / 200D simple average, %
  ma50DistPct:      number | null
  ma200DistPct:     number | null
  high52:           number | null
  low52:            number | null
  rangePos52:       number | null   // 0 at the 52W low … 100 at the 52W high
  asOf:             string
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Wilder ATR over completed sessions. The latest bar is the live/most recent
 *  session and is excluded so a half-finished day cannot understate volatility. */
export function wilderAtr(high: number[], low: number[], close: number[], period = 14): number | null {
  const n = close.length - 1                       // completed bars: 0 … n-1
  if (n < period + 1 || high.length !== close.length || low.length !== close.length) return null
  const tr: number[] = []
  for (let i = 1; i < n; i++) {
    const h = high[i], l = low[i], pc = close[i - 1]
    if (![h, l, pc].every(finite)) return null
    tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)))
  }
  if (tr.length < period) return null
  let atr = tr.slice(0, period).reduce((a, b) => a + b, 0) / period
  for (let i = period; i < tr.length; i++) atr = (atr * (period - 1) + tr[i]) / period
  return atr
}

/** Annualised realised volatility (%) from the last `n` daily log returns. */
export function realizedVol(close: number[], n = 20): number | null {
  if (close.length < n + 1) return null
  const rets: number[] = []
  for (let i = close.length - n; i < close.length; i++) {
    const r = Math.log(close[i] / close[i - 1])
    if (!finite(r)) return null
    rets.push(r)
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1)
  return Math.sqrt(variance) * Math.sqrt(252) * 100
}

export function movingAverage(close: number[], n = 200): number | null {
  if (close.length < n) return null
  const slice = close.slice(-n)
  return slice.every(finite) ? slice.reduce((a, b) => a + b, 0) / n : null
}

export function computePairStats(symbol: string, s: Series): PairStats {
  const pip = pipSize(symbol)
  const len = s.close.length
  const price = s.price
  const atr = wilderAtr(s.high, s.low, s.close, 14)
  const atrPips = atr === null ? null : atr / pip
  const lastRange = finite(s.high[len - 1]) && finite(s.low[len - 1]) ? (s.high[len - 1] - s.low[len - 1]) / pip : null
  const dist = (n: number) => { const m = movingAverage(s.close, n); return m ? (price / m - 1) * 100 : null }
  const w1m = Math.min(21, len)
  const range1m = Math.max(...s.high.slice(-w1m)) - Math.min(...s.low.slice(-w1m))
  const win = Math.min(252, len)
  const highs = s.high.slice(-win), lows = s.low.slice(-win)
  const hi = Math.max(price, ...highs.filter(finite))
  const lo = Math.min(price, ...lows.filter(finite))
  const span = hi - lo
  return {
    symbol, pip, decimals: pairDecimals(symbol), price,
    atr14Pips: atrPips,
    dayRangePips: lastRange,
    dayRangeOfAtr: lastRange !== null && atrPips ? (lastRange / atrPips) * 100 : null,
    range1mPips: Number.isFinite(range1m) ? range1m / pip : null,
    vol20d: realizedVol(s.close, 20),
    ma20DistPct: dist(20),
    ma50DistPct: dist(50),
    ma200DistPct: dist(200),
    high52: Number.isFinite(hi) ? hi : null,
    low52: Number.isFinite(lo) ? lo : null,
    rangePos52: span > 0 ? ((price - lo) / span) * 100 : null,
    asOf: new Date(s.asOf * 1000).toISOString(),
  }
}

/** Pearson correlation of two equal-length arrays; null when there is no variance. */
export function pearson(a: number[], b: number[]): number | null {
  const n = a.length
  if (n < 2 || b.length !== n) return null
  const ma = a.reduce((x, y) => x + y, 0) / n
  const mb = b.reduce((x, y) => x + y, 0) / n
  let num = 0, da = 0, db = 0
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb
    num += x * y; da += x * x; db += y * y
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : null
}

/** Correlation over the most recent `window` days present in BOTH maps (day → return). */
export function correlateByDay(
  a: Map<number, number>, b: Map<number, number>, window = 60, minDays = 30,
): number | null {
  const days = Array.from(a.keys()).filter(d => b.has(d)).sort((x, y) => x - y).slice(-window)
  if (days.length < minDays) return null
  return pearson(days.map(d => a.get(d)!), days.map(d => b.get(d)!))
}
