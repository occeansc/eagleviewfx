// ─────────────────────────────────────────────────────────────────────────────
//  EagleViewFX — Type System
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Any object that carries period return values.
 * Used by getPeriodValue() — accepts Sector, SectorHolding, or Benchmark
 * without requiring dirty casts.
 */
export interface HasPeriodValues {
  day_pct:        number | null
  week_pct:       number | null
  month_pct:      number | null
  quarter_pct:    number | null
  half_year_pct:  number | null   // 6M
  year_pct:       number | null   // 1Y
  five_year_pct:  number | null   // 5Y
  ytd_pct:        number | null
}

export interface Sector extends HasPeriodValues {
  id:           number
  name:         string
  stock_count:  number | null
  updated_at:   string
  // v3.0 ranks
  day_rank:            number | null
  ytd_rank:            number | null
  week_rank:           number | null
  month_rank:          number | null
  quarter_rank:        number | null
  half_year_rank:      number | null   // 6M
  year_rank:           number | null   // 1Y
  five_year_rank:      number | null   // 5Y
  day_rank_change:     number | null
  ytd_rank_change:     number | null
  week_rank_change:    number | null
  month_rank_change:   number | null
  quarter_rank_change:      number | null
  half_year_rank_change:    number | null   // 6M
  year_rank_change:         number | null   // 1Y
  five_year_rank_change:    number | null   // 5Y
  // Consecutive sessions the currency's daily strength kept the same sign
  streak:       number | null
  // v3.0 previous values for momentum delta
  prev_day_pct:     number | null
  prev_week_pct:    number | null
  prev_month_pct:   number | null
  prev_quarter_pct:    number | null
  prev_half_year_pct:  number | null   // 6M
  prev_year_pct:       number | null   // 1Y
  prev_five_year_pct:  number | null   // 5Y
  prev_ytd_pct:        number | null
  /** 60-session correlation of this currency's strength with each Market Pulse asset (−1 … +1). */
  correlation?:        Record<string, number | null>
  /** Per period: the cross where this currency gained most and the one where it gained least. */
  crosses?:            Partial<Record<Period, { best: CrossPick | null; worst: CrossPick | null }>>
}

/** A currency's result against one counterpart, signed for the currency itself. */
export interface CrossPick { vs: string; pair: string; pct: number }

export interface SectorHolding extends HasPeriodValues {
  id:              number
  sector_id:       number
  ticker:          string
  company_name:    string
  price:           number | null
  /** +1 when the row is signed for the pair's base currency, −1 for its quote currency. */
  sign?:           1 | -1
  pip?:            number
  decimals?:       number
  /** Average daily range over 14 completed sessions, in pips. */
  atr_pips?:       number | null
  // joined (available in screener)
  sectors?: { name: string }
}

export interface Benchmark extends HasPeriodValues {
  id:         number
  name:       string
  ticker:     string
  price:      number | null
  updated_at: string
}

export interface SectorSnapshot {
  sector_id: number
  ytd_pct:   number | null
  week_pct:  number | null
  synced_at: string
}

export type Period         = '1D' | '1W' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | '5Y'
export type RegimeType     = 'risk-on' | 'risk-off' | 'mixed' | 'loading'

export const PERIODS: Period[] = ['1M', '3M', '6M', 'YTD']

export const PERIOD_LABELS: Record<Period, string> = {
  '1D':  '1 Day',
  '1W':  '1 Week',
  '1M':  '1 Month',
  '3M':  '3 Months',
  '6M':  '6 Months',
  'YTD': 'Year to Date',
  '1Y':  '1 Year',
  '5Y':  '5 Years',
}

// ─── Period helpers ───────────────────────────────────────────────────────────

export function getPeriodValue(s: HasPeriodValues, period: Period): number | null {
  switch (period) {
    case '1D':  return s.day_pct
    case '1W':  return s.week_pct
    case '1M':  return s.month_pct
    case '3M':  return s.quarter_pct
    case '6M':  return s.half_year_pct
    case 'YTD': return s.ytd_pct
    case '1Y':  return s.year_pct
    case '5Y':  return s.five_year_pct
  }
}

export function getRankChange(s: Sector, period: Period): number | null {
  switch (period) {
    case '1D':  return s.day_rank_change
    case '1W':  return s.week_rank_change
    case '1M':  return s.month_rank_change
    case '3M':  return s.quarter_rank_change
    case '6M':  return s.half_year_rank_change
    case 'YTD': return s.ytd_rank_change
    case '1Y':  return s.year_rank_change
    case '5Y':  return s.five_year_rank_change
  }
}

/** Strongest and weakest cross for a currency over a period (counterpart currency + its move). */
export function getCrosses(s: Sector, period: Period): { best: CrossPick | null; worst: CrossPick | null } {
  return s.crosses?.[period] ?? { best: null, worst: null }
}

export function getMomentumDelta(s: Sector, period: Period, rounded = true): number | null {
  let curr: number | null = null
  let prev: number | null = null
  switch (period) {
    case '1D':  curr = s.day_pct;     prev = s.prev_day_pct;     break
    case '1W':  curr = s.week_pct;    prev = s.prev_week_pct;    break
    case '1M':  curr = s.month_pct;   prev = s.prev_month_pct;   break
    case '3M':  curr = s.quarter_pct;    prev = s.prev_quarter_pct;    break
    case '6M':  curr = s.half_year_pct; prev = s.prev_half_year_pct; break
    case 'YTD': curr = s.ytd_pct;       prev = s.prev_ytd_pct;       break
    case '1Y':  curr = s.year_pct;      prev = s.prev_year_pct;      break
    case '5Y':  curr = s.five_year_pct; prev = s.prev_five_year_pct; break
  }
  if (curr === null || prev === null) return null
  // Popup classification needs the unrounded delta; existing consumers retain rounding.
  if (!rounded) {
    const delta = curr - prev
    return Number.isFinite(curr) && Number.isFinite(prev) && Number.isFinite(delta) ? delta : null
  }
  return Math.round((curr - prev) * 10) / 10
}

// ─── Market Regime ────────────────────────────────────────────────────────────

const RISK_CURRENCIES  = ['AUD', 'CAD']   // commodity / growth-sensitive
const HAVEN_CURRENCY   = 'JPY'            // classic funding / safe-haven currency
const REGIME_MARGIN_PP = 0.3              // spread needed before calling a side

/** Risk appetite from FX alone: commodity currencies versus the yen over 1M and 3M.
 *  Both horizons must agree by more than the margin, otherwise the read is mixed. */
export function computeRegime(sectors: Sector[]): RegimeType {
  if (!sectors.length) return 'loading'
  const byCode = (code: string) => sectors.find(s => s.name.startsWith(code))
  const haven = byCode(HAVEN_CURRENCY)
  const risk = RISK_CURRENCIES.map(byCode).filter((s): s is Sector => !!s)
  if (!haven || !risk.length) return 'mixed'
  const spread = (p: Period) => {
    const h = getPeriodValue(haven, p)
    const r = risk.map(s => getPeriodValue(s, p)).filter((v): v is number => v !== null)
    return h === null || !r.length ? null : r.reduce((a, b) => a + b, 0) / r.length - h
  }
  const m = spread('1M'), q = spread('3M')
  if (m === null || q === null) return 'mixed'
  if (m > REGIME_MARGIN_PP && q > REGIME_MARGIN_PP)   return 'risk-on'
  if (m < -REGIME_MARGIN_PP && q < -REGIME_MARGIN_PP) return 'risk-off'
  return 'mixed'
}

/** "+1.4%" / "−0.3%" with a true minus sign; a value that rounds to zero carries no sign ("0.0%"). */
export function formatSigned(v: number | null | undefined, digits = 2, suffix = ''): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  // Decimal half-expand rounding avoids toFixed's binary midpoint asymmetry.
  // No multiplication by 10**digits: finite extremes must not overflow.
  const body = new Intl.NumberFormat('en-US', {
    useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(Math.abs(v))
  const sign = Number(body) === 0 ? '' : v < 0 ? '−' : '+'
  return `${sign}${body}${suffix}`
}

// Display only: stored streaks, scoring and badge thresholds stay uncapped.
export const STREAK_DISPLAY_CAP = 500

export function formatStreak(streak: number | null | undefined): string {
  if (typeof streak !== 'number' || !Number.isFinite(streak) || streak < 0) return '—'
  return streak > STREAK_DISPLAY_CAP ? `${STREAK_DISPLAY_CAP}+` : String(streak)
}

// ─── Price formatting ─────────────────────────────────────────────────────────

/** Quote formatting. Pass the symbol for exact FX conventions: 3 decimals for
 *  JPY-quoted pairs, 5 for the rest, grouped 2-decimal levels for market-pulse
 *  instruments. Without a symbol it falls back to magnitude. */
export function formatPrice(price: number | null, symbol?: string): string {
  if (price === null || !Number.isFinite(price)) return '—'
  if (symbol && /^[A-Z]{6}$/.test(symbol)) return price.toFixed(symbol.endsWith('JPY') ? 3 : 5)
  if (symbol) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (price >= 1000) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (price >= 10)   return price.toFixed(3)
  return price.toFixed(5)
}

/** Return formatting with a true minus: two decimals below ±10 (currency moves are small), one above. */
export function formatPct(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  return formatSigned(v, Math.abs(v) < 10 ? 2 : 1, '%')
}

/** Risk tone for one timeframe: AUD and CAD against JPY. Currency strengths offset each other,
 *  so counting winners says little; the commodity-versus-yen gap is the signal. */
export function periodTone(sectors: Sector[], period: Period): 'bull' | 'bear' | 'neutral' {
  const val = (code: string) => {
    const s = sectors.find(x => x.name.startsWith(code))
    return s ? getPeriodValue(s, period) : null
  }
  const risk = ['AUD', 'CAD'].map(val).filter((v): v is number => v !== null)
  const haven = val('JPY')
  if (!risk.length || haven === null) return 'neutral'
  const gap = risk.reduce((a, b) => a + b, 0) / risk.length - haven
  const margin = HEAT_SCALE[period] * 0.5
  return gap > margin ? 'bull' : gap < -margin ? 'bear' : 'neutral'
}

/** Typical meaningful move per period for currency strength / FX pairs. Heat colours
 *  are judged on move ÷ scale, so 1D tiles use the full palette just like 5Y tiles. */
export const HEAT_SCALE: Record<Period, number> = {
  '1D': 0.12, '1W': 0.3, '1M': 0.6, '3M': 1, '6M': 1.5, 'YTD': 1.8, '1Y': 2, '5Y': 5,
}
export function heatNorm(pct: number | null, period: Period): number | null {
  return pct === null ? null : pct / HEAT_SCALE[period]
}

/** Pips moved, derived from a % change and the quote it ended at. */
export function pipsFromPct(price: number | null | undefined, pct: number | null | undefined, pip: number | undefined): number | null {
  if (typeof price !== 'number' || typeof pct !== 'number' || !pip || !Number.isFinite(price) || !Number.isFinite(pct)) return null
  return (price - price / (1 + pct / 100)) / pip
}

/** "+42.1 pips" with a true minus sign. */
export function formatPips(v: number | null | undefined, signed = true): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  const body = signed ? formatSigned(v, Math.abs(v) < 100 ? 1 : 0) : Math.abs(v).toFixed(Math.abs(v) < 100 ? 1 : 0)
  return `${body} pips`
}
