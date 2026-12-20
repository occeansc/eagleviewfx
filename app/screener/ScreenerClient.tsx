'use client'

import { useState, useMemo } from 'react'
import { SectorHolding, Period, PERIOD_LABELS, getPeriodValue } from '@/lib/types'
import { CURRENCIES } from '@/lib/fx-config'
import { APP_VERSION } from '@/lib/version'
import { useWatchlist } from '@/lib/watchlist'
import { SearchIcon, TrendingUpIcon, TrendingDownIcon, GridIcon, BookmarkIcon } from '@/components/Icons'
import TickerModal from '@/components/TickerModal'
import PairTable, { TABLE_PERIODS, tableCardStyle } from '@/components/PairTable'

type Sort = 'move' | 'atr' | 'pair'

const SORTS: [Sort, string][] = [['move', 'Top movers'], ['atr', 'Most volatile'], ['pair', 'A–Z']]

export default function ScreenerClient({ holdings }: { holdings: SectorHolding[] }) {
  const [period,    setPeriod]    = useState<Period>('1D')
  const [query,     setQuery]     = useState('')
  const [currency,  setCurrency]  = useState<string>('all')
  const [direction, setDirection] = useState<'all' | 'positive' | 'negative'>('all')
  const [sort,      setSort]      = useState<Sort>('move')
  const [selected,  setSelected]  = useState<SectorHolding | null>(null)
  const { toggle, isPinned } = useWatchlist()

  const filtered = useMemo(() => {
    let rows = holdings.slice()
    if (currency !== 'all') rows = rows.filter(h => h.ticker.includes(currency))
    const q = query.trim().toLowerCase().replace(/[\s/]+/g, '')
    if (q) rows = rows.filter(h =>
      h.ticker.toLowerCase().includes(q) || (h.company_name ?? '').toLowerCase().replace(/[\s/]+/g, '').includes(q))
    if (direction === 'positive') rows = rows.filter(h => (getPeriodValue(h, period) ?? -1) >= 0)
    if (direction === 'negative') rows = rows.filter(h => (getPeriodValue(h, period) ?? 1) < 0)

    const val = (h: SectorHolding) => getPeriodValue(h, period)
    return rows.sort((a, b) => {
      if (sort === 'pair') return a.ticker.localeCompare(b.ticker)
      if (sort === 'atr')  return (b.atr_pips ?? -Infinity) - (a.atr_pips ?? -Infinity) || a.ticker.localeCompare(b.ticker)
      const av = val(a), bv = val(b)
      if (av === null && bv === null) return a.ticker.localeCompare(b.ticker)
      if (av === null) return 1
      if (bv === null) return -1
      return (direction === 'negative' ? av - bv : bv - av) || a.ticker.localeCompare(b.ticker)
    })
  }, [holdings, period, query, currency, direction, sort])

  const posCount = filtered.filter(h => (getPeriodValue(h, period) ?? -1) >= 0).length
  const negCount = filtered.filter(h => (getPeriodValue(h, period) ?? 1) < 0).length

  const field = 'w-full text-base sm:text-[13px] bg-slate-50/80 dark:bg-white/5 border border-slate-200/60 dark:border-white/20 rounded-[12px] px-3 py-2.5 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-gold-400/40 focus:border-gold-400 transition-all'

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-6">

      <div className="mb-6 pr-14 sm:pr-0">
        <h2 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-1">Pair Screener</h2>
        <p className="text-[12px] text-slate-400 dark:text-slate-500">
          {filtered.length} {filtered.length === 1 ? 'pair' : 'pairs'}
          {(posCount > 0 || negCount > 0) && (
            <>
              {' · '}
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">{posCount}↑</span>
              {' '}
              <span className="text-rose-500 dark:text-rose-400 font-bold">{negCount}↓</span>
            </>
          )}
          {' · '}{PERIOD_LABELS[period]}
        </p>
      </div>

      <div className="rounded-[22px] p-4 mb-5 space-y-3" style={tableCardStyle}>
        <div className="relative">
          <SearchIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            inputMode="search"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search pairs"
            placeholder="Search pairs"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className={`${field} pl-10 pr-4 placeholder:text-slate-400`}
          />
        </div>

        <div className="period-bar screener-period-bar">
          <div className="period-control screener-period-control" aria-label="Timeframe">
            <div className="period-control-inner">
              {TABLE_PERIODS.map(p => (
                <button key={p} onClick={() => setPeriod(p)} className={`period-pill ${period === p ? 'period-pill-active' : ''}`}>{p}</button>
              ))}
            </div>
          </div>

          <div className="period-filter-group" aria-label="Direction">
            <div className="w-px h-5 self-center ml-0.5 mr-1 bg-slate-300/50 dark:bg-white/15" />
            <button
              type="button" onClick={() => setDirection('all')}
              className={`period-pill period-pill-icon flex items-center justify-center gap-1 ${direction === 'all' ? 'period-pill-active' : ''}`}
              aria-label="All pairs" aria-pressed={direction === 'all'} title="All pairs"
            >
              <GridIcon size={11} /><span className="hidden sm:inline">All</span>
            </button>
            <button
              type="button" onClick={() => setDirection('positive')}
              className={`period-pill period-pill-icon flex items-center justify-center ${direction === 'positive' ? 'period-pill-active !bg-emerald-50 dark:!bg-emerald-500/10 !text-emerald-700 dark:!text-emerald-300 !border-emerald-200/80 dark:!border-emerald-500/25 !shadow-none' : ''}`}
              aria-label="Rising pairs" aria-pressed={direction === 'positive'} title="Rising pairs"
            >
              <TrendingUpIcon size={11} className="text-emerald-500 dark:text-emerald-400" />
            </button>
            <button
              type="button" onClick={() => setDirection('negative')}
              className={`period-pill period-pill-icon flex items-center justify-center ${direction === 'negative' ? 'period-pill-active !bg-rose-50 dark:!bg-rose-500/10 !text-rose-700 dark:!text-rose-300 !border-rose-200/80 dark:!border-rose-500/25 !shadow-none' : ''}`}
              aria-label="Falling pairs" aria-pressed={direction === 'negative'} title="Falling pairs"
            >
              <TrendingDownIcon size={11} className="text-rose-500 dark:text-rose-400" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select aria-label="Currency" value={currency} onChange={e => setCurrency(e.target.value)} className={field}>
            <option value="all">All currencies</option>
            {CURRENCIES.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
          </select>
          <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as Sort)} className={field}>
            {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded-[22px] overflow-hidden" style={tableCardStyle}>
        <PairTable
          rows={filtered}
          period={period}
          onSelect={setSelected}
          lead={h => (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); toggle(h.ticker) }}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                isPinned(h.ticker) ? 'text-amber-400' : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
              }`}
              aria-label={isPinned(h.ticker) ? `Remove ${h.ticker} from watchlist` : `Add ${h.ticker} to watchlist`}
              aria-pressed={isPinned(h.ticker)}
            >
              <BookmarkIcon size={13} filled={isPinned(h.ticker)} />
            </button>
          )}
          empty={
            <div className="text-center py-16">
              <SearchIcon size={28} className="mx-auto mb-3 text-slate-200 dark:text-slate-700" />
              <p className="text-slate-500 dark:text-slate-400 font-semibold text-[13px]">No pairs match</p>
            </div>
          }
        />
      </div>

      <p className="text-center text-[10px] text-slate-300 dark:text-slate-600 mt-5 tracking-wide">
        EAGLEVIEWFX V{APP_VERSION}
      </p>

      {selected && (
        <TickerModal
          holding={selected}
          sectorName={selected.sectors?.name ?? ''}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
