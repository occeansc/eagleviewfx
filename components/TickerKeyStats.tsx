import type { TickerInfo } from '@/app/api/ticker-info/[symbol]/route'
import { formatPrice, formatSigned, formatPips } from '@/lib/types'

const tile = 'rounded-[12px] px-3 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/10'
const label = 'text-[8px] font-bold tracking-[0.07em] uppercase text-slate-400 dark:text-slate-500 mb-1'
const value = 'text-[14px] font-bold text-slate-800 dark:text-slate-200 tabular-nums'
const sub = 'text-[9px] font-medium text-slate-400 dark:text-slate-500 tabular-nums mt-0.5'
const up = 'text-emerald-700 dark:text-emerald-300'
const down = 'text-rose-700 dark:text-rose-300'

const num = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
const tone = (v: number | null | undefined) => (!num(v) || v === 0 ? 'text-slate-500 dark:text-slate-400' : v > 0 ? up : down)

// The pair's own numbers: ranges in pips, volatility, distance from trend and 52-week position.
// Rendered by the modal and regression tests using the approved tile design.
export default function TickerKeyStats({ info, loading }: { info: TickerInfo | null; loading: boolean }) {
  const st = info?.stats ?? null
  const sym = st?.symbol
  const mas: [string, number | null | undefined][] = [
    ['20D', st?.ma20DistPct], ['50D', st?.ma50DistPct], ['200D', st?.ma200DistPct],
  ]

  return (
    <div className="px-5 pb-5">
      <div className="h-px bg-slate-100 dark:bg-white/10 mb-4" />
      <p className="text-[8px] font-bold tracking-[0.10em] uppercase text-slate-400 dark:text-slate-500 mb-3">
        Key Stats
      </p>

      {loading ? (
        <div className="grid grid-cols-2 gap-2.5 animate-pulse">
          {[0, 1, 2, 3, 4, 5].map(i => (
            <div key={i} className={`h-14 rounded-[12px] bg-slate-100 dark:bg-white/5 ${i > 3 ? 'col-span-2' : ''}`} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={tile}>
            <p className={label}>ATR · 14D</p>
            <p className={value}>{num(st?.atr14Pips) ? formatPips(st.atr14Pips, false) : 'N/A'}</p>
          </div>

          <div className={tile}>
            <p className={label}>Day Range</p>
            <p className={value}>{num(st?.dayRangePips) ? formatPips(st.dayRangePips, false) : 'N/A'}</p>
            {num(st?.dayRangeOfAtr) && <p className={sub}>{Math.round(st.dayRangeOfAtr)}% of ATR</p>}
          </div>

          <div className={tile}>
            <p className={label}>1M Range</p>
            <p className={value}>{num(st?.range1mPips) ? formatPips(st.range1mPips, false) : 'N/A'}</p>
          </div>

          <div className={tile}>
            <p className={label}>Volatility · 20D ann.</p>
            <p className={value}>{num(st?.vol20d) ? `${st.vol20d.toFixed(1)}%` : 'N/A'}</p>
          </div>

          <div className={`${tile} col-span-2`}>
            <p className={`${label} mb-1.5`}>Distance from average</p>
            <div className="grid grid-cols-3 gap-2">
              {mas.map(([name, v]) => (
                <div key={name}>
                  <p className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">{name}</p>
                  <p className={`text-[13px] font-bold tabular-nums ${tone(v)}`}>{num(v) ? formatSigned(v, 2, '%') : 'N/A'}</p>
                </div>
              ))}
            </div>
          </div>

          <div className={`${tile} col-span-2`}>
            <div className="flex items-baseline justify-between mb-1.5">
              <p className={`${label} mb-0`}>52W Range</p>
              <p className="text-[9px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                {num(st?.rangePos52) ? `${Math.round(st.rangePos52)}%` : ' '}
              </p>
            </div>
            <div
              className="relative h-1.5 rounded-full bg-slate-200/70 dark:bg-white/10"
              role="img"
              aria-label={num(st?.rangePos52) ? `Price at ${Math.round(st.rangePos52)}% of its 52 week range` : '52 week range unavailable'}
            >
              {num(st?.rangePos52) && (
                <span
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-amber-500 border-2 border-white dark:border-slate-900 shadow"
                  style={{ left: `${Math.min(100, Math.max(0, st.rangePos52))}%` }}
                />
              )}
            </div>
            <div className="flex justify-between mt-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              <span>{num(st?.low52) ? formatPrice(st.low52, sym) : '—'}</span>
              <span>{num(st?.high52) ? formatPrice(st.high52, sym) : '—'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
