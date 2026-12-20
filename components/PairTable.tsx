'use client'

import type { ReactNode } from 'react'
import { SectorHolding, Period, getPeriodValue, formatPrice, formatPct, formatPips, pipsFromPct } from '@/lib/types'
import { pairKind } from '@/lib/fx-config'

export const TABLE_PERIODS: Period[] = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y']

export const tableCardStyle = {
  background: 'var(--bg-surface-1)',
  border:     '1px solid var(--border-subtle)',
  boxShadow:  'var(--shadow-glass)',
}

const DESKTOP_COLS = 'grid-cols-[36px_84px_minmax(150px,1fr)_84px_64px_80px_repeat(8,56px)]'
const MOBILE_COLS  = 'grid-cols-[30px_70px_minmax(0,1fr)_72px_78px]'

const up   = 'text-emerald-600 dark:text-emerald-400'
const down = 'text-rose-600 dark:text-rose-400'
const chipUp   = 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-500/25'
const chipDown = 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-100 dark:border-rose-500/25'
const chipNone = 'bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-white/10'

export type TableRow = SectorHolding

function tone(v: number | null) {
  return v === null ? 'text-slate-300 dark:text-slate-600' : v >= 0 ? up : down
}

function PairChip({ ticker, v, small }: { ticker: string; v: number | null; small?: boolean }) {
  return (
    <span className={`font-mono font-bold text-center inline-block tabular-nums ${small ? 'text-[10px] px-1 py-1 rounded-[7px]' : 'text-[11px] px-1.5 py-1 rounded-[8px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]'} ${v === null ? chipNone : v >= 0 ? chipUp : chipDown}`}>
      {ticker}
    </span>
  )
}

interface Props {
  rows:     TableRow[]
  period:   Period
  onSelect: (row: TableRow) => void
  /** Leading cell: a rank number or a bookmark toggle. */
  lead:     (row: TableRow, index: number) => ReactNode
  empty?:   ReactNode
}

/** Pairs in their own direction: price, ATR, selected-period pip move and every timeframe. */
export default function PairTable({ rows, period, onSelect, lead, empty }: Props) {
  if (rows.length === 0) return <>{empty}</>
  return (
    <>
      {/* Tablet / desktop */}
      <div className="hidden sm:block overflow-x-auto">
        <div style={{ minWidth: '1000px' }}>
          <div className={`grid ${DESKTOP_COLS} gap-x-2 text-[9px] font-bold tracking-[0.09em] uppercase text-slate-400 dark:text-slate-500 px-4 py-3 bg-slate-50/70 dark:bg-white/5 border-b border-slate-100 dark:border-white/10`}>
            <span />
            <span>Pair</span>
            <span />
            <span className="text-right">Price</span>
            <span className="text-right">ATR</span>
            <span className="text-right text-slate-700 dark:text-slate-300">{period} Pips</span>
            {TABLE_PERIODS.map(p => (
              <span key={p} className={`text-right ${p === period ? 'text-slate-700 dark:text-slate-300' : ''}`}>{p}</span>
            ))}
          </div>
          <div className="divide-y divide-slate-50 dark:divide-white/5">
            {rows.map((h, i) => {
              const val  = getPeriodValue(h, period)
              const pips = pipsFromPct(h.price, val, h.pip)
              return (
                <div
                  key={h.ticker}
                  role="button" tabIndex={0}
                  onClick={() => onSelect(h)}
                  onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(h) } }}
                  className={`grid ${DESKTOP_COLS} gap-x-2 items-center px-4 py-2.5 transition-colors cursor-pointer outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-white/5 ${
                    val !== null && val < 0 ? 'hover:bg-rose-50/40 dark:hover:bg-rose-500/10' : 'hover:bg-emerald-50/40 dark:hover:bg-emerald-500/10'
                  }`}
                >
                  <span className="flex items-center justify-center text-[11px] text-slate-300 dark:text-slate-600 tabular-nums font-mono">{lead(h, i)}</span>
                  <PairChip ticker={h.ticker} v={val} />
                  <div className="min-w-0 px-2">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{h.company_name}</p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{pairKind(h.ticker)}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 text-right tabular-nums">{formatPrice(h.price ?? null, h.ticker)}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 text-right tabular-nums">
                    {typeof h.atr_pips === 'number' ? formatPips(h.atr_pips, false).replace(' pips', '') : '—'}
                  </span>
                  <span className={`font-mono text-[12px] font-bold text-right tabular-nums ${tone(pips)}`}>
                    {pips !== null ? formatPips(pips).replace(' pips', '') : '—'}
                  </span>
                  {TABLE_PERIODS.map(p => {
                    const v = getPeriodValue(h, p)
                    const bold = p === period
                    return (
                      <span key={p} className={`font-mono text-right tabular-nums ${
                        bold ? `text-[13px] font-bold ${tone(v)}` : `text-[11px] ${v === null ? 'text-slate-300 dark:text-slate-600' : v >= 0 ? 'text-emerald-500/80' : 'text-rose-400/90'}`
                      }`}>
                        {v !== null ? formatPct(v) : '—'}
                      </span>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Phone */}
      <div className="sm:hidden">
        <div className={`grid ${MOBILE_COLS} gap-x-2 text-[9px] font-bold tracking-[0.09em] uppercase text-slate-400 dark:text-slate-500 px-3 py-2.5 bg-slate-50/70 dark:bg-white/5 border-b border-slate-100 dark:border-white/10`}>
          <span />
          <span>Pair</span>
          <span />
          <span className="text-right">Price</span>
          <span className="text-right text-slate-700 dark:text-slate-300">{period}</span>
        </div>
        <div className="divide-y divide-slate-50 dark:divide-white/5">
          {rows.map((h, i) => {
            const val  = getPeriodValue(h, period)
            const pips = pipsFromPct(h.price, val, h.pip)
            return (
              <div
                key={`${h.ticker}-m`}
                role="button" tabIndex={0}
                onClick={() => onSelect(h)}
                onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(h) } }}
                className={`grid ${MOBILE_COLS} gap-x-2 items-center px-3 py-2.5 transition-colors cursor-pointer outline-none active:bg-slate-50 dark:active:bg-white/5`}
              >
                <span className="flex items-center justify-center text-[11px] text-slate-300 dark:text-slate-600 tabular-nums font-mono">{lead(h, i)}</span>
                <PairChip ticker={h.ticker} v={val} small />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate leading-tight">{pairKind(h.ticker)}</p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate tabular-nums">
                    {typeof h.atr_pips === 'number' ? `ATR ${formatPips(h.atr_pips, false).replace(' pips', '')}` : ' '}
                  </p>
                </div>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 text-right tabular-nums">{formatPrice(h.price ?? null, h.ticker)}</span>
                <div className="text-right">
                  <p className={`font-mono text-[13px] font-bold tabular-nums leading-tight ${tone(val)}`}>{val !== null ? formatPct(val) : '—'}</p>
                  <p className={`font-mono text-[10px] tabular-nums leading-tight ${tone(pips)} opacity-80`}>{pips !== null ? formatPips(pips).replace(' pips', '') : ''}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
