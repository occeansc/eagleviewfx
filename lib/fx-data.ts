import type { Sector, SectorHolding, Benchmark, SectorSnapshot, Period, CrossPick } from './types'
import { PAIRS, CURRENCIES, PULSE, yahooSymbol, pipSize, pairDecimals } from './fx-config'
import { computePairStats, correlateByDay } from './fx-stats'
import type { Series, PairStats } from './fx-stats'

export { PAIRS, CURRENCIES, PULSE, yahooSymbol }
export type { Series, PairStats }

// EagleViewFX content model, EagleView shapes unchanged:
// sectors = currency strength groups, holdings = pairs, benchmarks = market pulse.

// ── Fetching ─────────────────────────────────────────────────────────────────
// Yahoo chart API, server side, no key. A 5 s per-host timeout keeps a slow
// upstream from running into the free plan's function time limit, and in-flight
// requests are shared so concurrent routes never fetch the same symbol twice.
const TTL_MS = 300_000
const FETCH_TIMEOUT_MS = 5_000
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']
const cache = new Map<string, { at: number; data: Series }>()
const inflight = new Map<string, Promise<Series | null>>()

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Parse a Yahoo v8 chart payload into daily OHLC. Exported for offline tests. */
export function parseSeries(json: any): Series | null {
  const res = json?.chart?.result?.[0]
  if (!res) return null
  const q = res.indicators?.quote?.[0]
  const stamps: unknown[] = res.timestamp || []
  const ts: number[] = [], high: number[] = [], low: number[] = [], close: number[] = []
  stamps.forEach((t, i) => {
    const c = q?.close?.[i]
    if (!isNum(t) || !isNum(c) || c <= 0) return
    const h = q?.high?.[i], l = q?.low?.[i]
    ts.push(t); close.push(c)
    high.push(isNum(h) && h > 0 ? Math.max(h, c) : c)
    low.push(isNum(l) && l > 0 ? Math.min(l, c) : c)
  })
  if (close.length < 30) return null
  const last = close.length - 1
  const price = isNum(res.meta?.regularMarketPrice) && res.meta.regularMarketPrice > 0 ? res.meta.regularMarketPrice : close[last]
  // The live quote belongs inside the latest bar's range.
  high[last] = Math.max(high[last], price)
  low[last] = Math.min(low[last], price)
  const asOf = isNum(res.meta?.regularMarketTime) ? res.meta.regularMarketTime : ts[last]
  return { ts, high, low, close, price, asOf }
}

async function loadSeries(symbol: string): Promise<Series | null> {
  for (const host of HOSTS) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
    try {
      const r = await fetch(
        `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d`,
        { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: ctrl.signal, next: { revalidate: 300 } },
      )
      if (!r.ok) continue
      const data = parseSeries(await r.json())
      if (data) { cache.set(symbol, { at: Date.now(), data }); return data }
    } catch { /* try the next host */ } finally { clearTimeout(timer) }
  }
  return cache.get(symbol)?.data ?? null   // stale beats empty
}

/** Cached daily series for a Yahoo symbol ("EURUSD=X", "^GSPC"). */
export async function fetchSeries(symbol: string): Promise<Series | null> {
  const hit = cache.get(symbol)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data
  let task = inflight.get(symbol)
  if (!task) {
    task = loadSeries(symbol).finally(() => inflight.delete(symbol))
    inflight.set(symbol, task)
  }
  return task
}

/** Series for one of the tracked pairs, by plain symbol ("EURUSD"). */
export const fetchPairSeries = (pair: string) => fetchSeries(yahooSymbol(pair))

// ── Period maths ─────────────────────────────────────────────────────────────
const PERIOD_DAYS: Record<string, number> = { '1D': 1, '1W': 5, '1M': 21, '3M': 63, '6M': 126, '1Y': 252, '5Y': 1260 }
const FIELDS: Record<Period, string> = {
  '1D': 'day_pct', '1W': 'week_pct', '1M': 'month_pct', '3M': 'quarter_pct',
  '6M': 'half_year_pct', 'YTD': 'ytd_pct', '1Y': 'year_pct', '5Y': 'five_year_pct',
}
const RANK: Record<Period, string> = {
  '1D': 'day', '1W': 'week', '1M': 'month', '3M': 'quarter',
  '6M': 'half_year', 'YTD': 'ytd', '1Y': 'year', '5Y': 'five_year',
}
const PERIOD_LIST = Object.keys(FIELDS) as Period[]
const DAY = 86_400
const ALIGN_TOLERANCE = 6 * 3600   // bars for the same session can be stamped hours apart

/** % change over `period`, measured at bar `end` (default: latest, using the live quote). */
export function pctAt(s: Series, period: Period, end = s.close.length - 1): number | null {
  if (end < 1) return null
  let base: number | undefined
  if (period === 'YTD') {
    const y = new Date(s.ts[end] * 1000).getUTCFullYear()
    for (let i = end; i >= 0; i--) {
      if (new Date(s.ts[i] * 1000).getUTCFullYear() < y) { base = s.close[i]; break }
    }
  } else {
    base = s.close[Math.max(0, end - PERIOD_DAYS[period])]
  }
  if (!base) return null
  const last = end === s.close.length - 1 ? s.price : s.close[end]
  return (last / base - 1) * 100
}

/** Index of the last bar at or before time `t`, or -1. Aligns different pairs by date. */
function idxAt(s: Series, t: number): number {
  let lo = 0, hi = s.ts.length - 1, ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (s.ts[mid] <= t + ALIGN_TOLERANCE) { ans = mid; lo = mid + 1 } else hi = mid - 1
  }
  return ans
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

function returnsByDay(s: Series, shiftSec: number): Map<number, number> {
  const m = new Map<number, number>()
  for (let i = 1; i < s.close.length; i++) m.set(Math.floor((s.ts[i] + shiftSec) / DAY), s.close[i] / s.close[i - 1] - 1)
  return m
}

// ── Main assembly ────────────────────────────────────────────────────────────
type Holding = SectorHolding & { sectors: { name: string } }
type FxData = {
  sectors: Sector[]; benchmarks: Benchmark[]; holdings: Holding[]
  snapshots: Record<number, SectorSnapshot[]>; asOf: string
}

let memo: { at: number; task: Promise<FxData> } | null = null

/** Everything the app shows, from live series. Memoised briefly per instance. */
export function getFxData(): Promise<FxData> {
  if (memo && Date.now() - memo.at < 60_000) return memo.task
  const task = buildFxData()
  memo = { at: Date.now(), task }
  task.then(d => { if (!d.holdings.length && memo?.task === task) memo = null }, () => { if (memo?.task === task) memo = null })
  return task
}

async function buildFxData(): Promise<FxData> {
  const pairSeries = new Map<string, Series>()
  const pulseSeries = new Map<string, Series>()
  await Promise.all([
    ...PAIRS.map(async ([t]) => { const s = await fetchPairSeries(t); if (s) pairSeries.set(t, s) }),
    ...PULSE.map(async ([t]) => { const s = await fetchSeries(t); if (s) pulseSeries.set(t, s) }),
  ])

  const asOfSec = Math.max(0, ...Array.from(pairSeries.values()).map(s => s.asOf))
  const updated = new Date(asOfSec ? asOfSec * 1000 : Date.now()).toISOString()

  const benchmarks: Benchmark[] = PULSE.filter(([t]) => pulseSeries.has(t)).map(([t, name], i) => {
    const s = pulseSeries.get(t)!
    const vals: any = {}
    for (const p of PERIOD_LIST) vals[FIELDS[p]] = pctAt(s, p)
    return { id: i + 1, name, ticker: t, price: s.price, updated_at: updated, ...vals }
  })

  // Timeline for aligned history: the longest pair series.
  const timeline = Array.from(pairSeries.values()).sort((a, b) => b.ts.length - a.ts.length)[0]?.ts ?? []
  const pairsOf = (code: string) => PAIRS.filter(([pair]) => pair.includes(code) && pairSeries.has(pair))
  const signed = (pair: string, code: string, v: number) => (pair.startsWith(code) ? v : -v)

  /** Equal-weighted signed pair move for a currency, as of timeline time `t` (default: now). */
  const strengthAt = (code: string, period: Period, t?: number): number | null => {
    const vals: number[] = []
    for (const [pair] of pairsOf(code)) {
      const s = pairSeries.get(pair)!
      const end = t === undefined ? s.close.length - 1 : idxAt(s, t)
      const v = pctAt(s, period, end)
      if (v !== null) vals.push(signed(pair, code, v))
    }
    return mean(vals)
  }

  // Pairs appear under both currencies; `sign` says which side a row is signed for.
  const stats = new Map<string, PairStats>()
  for (const [pair] of PAIRS) { const s = pairSeries.get(pair); if (s) stats.set(pair, computePairStats(pair, s)) }
  const holdings: Holding[] = []
  let hid = 1
  CURRENCIES.forEach(([code, name], ci) => {
    for (const [pair, pairName] of PAIRS) {
      if (!pair.includes(code)) continue
      const s = pairSeries.get(pair)
      if (!s) continue
      const sign: 1 | -1 = pair.startsWith(code) ? 1 : -1
      const vals: any = {}
      for (const p of PERIOD_LIST) { const v = pctAt(s, p); vals[FIELDS[p]] = v === null ? null : v * sign }
      holdings.push({
        id: hid++, sector_id: ci + 1, ticker: pair, company_name: pairName, price: s.price,
        sign, pip: pipSize(pair), decimals: pairDecimals(pair), atr_pips: stats.get(pair)?.atr14Pips ?? null,
        sectors: { name: `${code} · ${name}` }, ...vals,
      })
    }
  })

  // Strength correlation with each pulse asset (60 sessions, aligned by day).
  const pairDays = new Map<string, Map<number, number>>()
  pairSeries.forEach((s, pair) => pairDays.set(pair, returnsByDay(s, 12 * 3600)))
  const pulseDays = new Map<string, Map<number, number>>()
  pulseSeries.forEach((s, t) => pulseDays.set(t, returnsByDay(s, 0)))
  const strengthDays = (code: string) => {
    const acc = new Map<number, number[]>()
    for (const [pair] of pairsOf(code)) {
      pairDays.get(pair)!.forEach((r, d) => {
        const list = acc.get(d) ?? []
        list.push(signed(pair, code, r))
        acc.set(d, list)
      })
    }
    const out = new Map<number, number>()
    acc.forEach((list, d) => out.set(d, mean(list)!))
    return out
  }

  const sectors: Sector[] = CURRENCIES.map(([code, name], ci) => {
    const o: any = {
      id: ci + 1, name: `${code} · ${name}`,
      stock_count: holdings.filter(h => h.sector_id === ci + 1).length, updated_at: updated,
    }
    const prevT = timeline.length > 1 ? timeline[timeline.length - 2] : undefined
    for (const p of PERIOD_LIST) {
      o[FIELDS[p]] = strengthAt(code, p)
      o[`prev_${FIELDS[p]}`] = prevT === undefined ? null : strengthAt(code, p, prevT)
    }
    // Streak: consecutive sessions the currency's daily strength kept the same sign.
    let streak = 0
    const today = strengthAt(code, '1D')
    if (today !== null && today !== 0) {
      const dir = Math.sign(today)
      for (let back = 1; back < 60 && back <= timeline.length; back++) {
        const m = strengthAt(code, '1D', timeline[timeline.length - back])
        if (m === null || Math.sign(m) !== dir) break
        streak++
      }
    }
    o.streak = streak
    const own = strengthDays(code)
    o.correlation = Object.fromEntries(PULSE.map(([t]) => {
      const days = pulseDays.get(t)
      return [t, days ? correlateByDay(own, days, 60, 30) : null]
    }))
    // Strongest and weakest cross: the counterpart this currency gained most / least against.
    const picks = holdings.filter(h => h.sector_id === ci + 1)
    o.crosses = Object.fromEntries(PERIOD_LIST.map(p => {
      const rows = picks
        .map(h => ({ vs: h.ticker.replace(code, ''), pair: h.ticker, pct: (h as any)[FIELDS[p]] as number | null }))
        .filter((r): r is CrossPick => typeof r.pct === 'number')
        .sort((x, y) => y.pct - x.pct)
      return [p, { best: rows[0] ?? null, worst: rows.length > 1 ? rows[rows.length - 1] : null }]
    }))
    return o as Sector
  })

  // Ranks + rank change vs the previous session.
  for (const p of PERIOD_LIST) {
    const key = FIELDS[p], prevKey = `prev_${key}`
    const by = (k: string) => [...sectors].sort((a, b) => ((b as any)[k] ?? -Infinity) - ((a as any)[k] ?? -Infinity))
    by(key).forEach((s, i) => { (s as any)[`${RANK[p]}_rank`] = i + 1 })
    by(prevKey).forEach((s, i) => { (s as any)[`${RANK[p]}_rank_change`] = (i + 1) - (s as any)[`${RANK[p]}_rank`] })
  }

  // Sparkline history: YTD and 1W strength sampled weekly across the last year.
  const snapshots: Record<number, SectorSnapshot[]> = {}
  sectors.forEach((sec, ci) => {
    const code = CURRENCIES[ci][0]
    snapshots[sec.id] = []
    const start = Math.max(0, timeline.length - 252)
    const picks: number[] = []
    for (let i = start; i < timeline.length; i += 5) picks.push(i)
    if (timeline.length && picks[picks.length - 1] !== timeline.length - 1) picks.push(timeline.length - 1)   // always end on the latest session
    for (const i of picks) {
      snapshots[sec.id].push({
        sector_id: sec.id, ytd_pct: strengthAt(code, 'YTD', timeline[i]),
        week_pct: strengthAt(code, '1W', timeline[i]), synced_at: new Date(timeline[i] * 1000).toISOString(),
      })
    }
  })

  return { sectors, benchmarks, holdings, snapshots, asOf: updated }
}
