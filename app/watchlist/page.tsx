'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  SectorHolding, Period, PERIOD_LABELS,
  getPeriodValue, formatPct,
} from '@/lib/types'
import { isPair } from '@/lib/fx-config'
import { APP_VERSION } from '@/lib/version'
import { useWatchlist } from '@/lib/watchlist'
import { BookmarkIcon, TrendingUpIcon, TrendingDownIcon } from '@/components/Icons'
import TickerModal from '@/components/TickerModal'
import PairTable, { TABLE_PERIODS } from '@/components/PairTable'

const WATCHLIST_PERIODS = TABLE_PERIODS
const CACHE_KEY = 'eagleviewfx-watchlist-rows-v1'

type WatchlistHolding = SectorHolding & { sectors?: { name: string } }

const cardStyle = {
  background:  'var(--bg-surface-1)',
  border:      '1px solid var(--border-subtle)',
  boxShadow:   'var(--shadow-glass)',
}

export default function WatchlistPage() {
  const [holdings, setHoldings] = useState<WatchlistHolding[]>([])
  const [selectedTicker, setSelectedTicker] = useState<WatchlistHolding | null>(null)
  const [period, setPeriod] = useState<Period>('1D')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { pinnedTickers, toggle, isPinned, ready } = useWatchlist()
  const pinned = useMemo<string[]>(() => pinnedTickers.filter(t => isPair(t)), [pinnedTickers])
  const pinnedKey = useMemo(() => pinned.slice().sort().join(','), [pinned])

  useEffect(() => {
    if (!ready) return
    const symbols = pinnedKey ? pinnedKey.split(',') : []
    if (symbols.length === 0) {
      setHoldings([]); setLoading(false); setFailed(false)
      return
    }
    // Last saved rows are shown straight away; a fresh fetch replaces them.
    let saved: WatchlistHolding[] | null = null
    try { saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')?.rows ?? null } catch { /* ignore */ }
    if (Array.isArray(saved) && saved.length) { setHoldings(saved); setLoading(false) } else setLoading(true)
    setFailed(false)

    let active = true
    fetch(`/api/holdings?tickers=${symbols.join(',')}`)
      .then(r => { if (!r.ok) throw new Error('bad status'); return r.json() })
      .then(({ holdings: data }) => {
        if (!active) return
        if (!Array.isArray(data)) throw new Error('bad payload')
        setHoldings(data as WatchlistHolding[])
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ rows: data, at: Date.now() })) } catch { /* ignore */ }
        setLoading(false)
      })
      .catch(() => { if (active) { setFailed(true); setLoading(false) } })
    return () => { active = false }
  }, [ready, pinnedKey, attempt])

  const rows = useMemo(() => {
    if (!ready || pinned.length === 0) return []
    const selected = new Set(pinned)
    return holdings
      .filter(h => selected.has(h.ticker.toUpperCase()) && h.sign !== -1)
      .filter((h, i, all) => all.findIndex(o => o.ticker === h.ticker) === i)
      .sort((a, b) => {
        const av = getPeriodValue(a, period), bv = getPeriodValue(b, period)
        if (av === null && bv === null) return a.ticker.localeCompare(b.ticker)
        if (av === null) return 1
        if (bv === null) return -1
        return bv - av
      })
  }, [holdings, period, pinned, ready])

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] space-y-3">
        {[1,2,3].map(i => (
          <div key={i} className="animate-pulse h-16 rounded-[20px] bg-white/70 dark:bg-slate-900/70 border border-slate-100 dark:border-white/10" />
        ))}
      </div>
    )
  }

  const stat = (p: Period) => {
    const rets = rows.map(s => getPeriodValue(s, p)).filter((v): v is number => v !== null)
    return { rets, avg: rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : null, up: rets.filter(v => v >= 0).length }
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between mb-5 sm:mb-6 gap-3 sm:gap-4">
        <div className="pr-14 sm:pr-0">
          <h2 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">Watchlist</h2>
          <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-0.5">
            {rows.length === 0
              ? 'Bookmark a pair to track it here'
              : `${rows.length} pair${rows.length !== 1 ? 's' : ''} · ${PERIOD_LABELS[period]}`}
          </p>
        </div>

        {rows.length > 0 && (
          <div className="period-control sm:shrink-0 w-full sm:w-auto" style={{ maxWidth: '100%' }}>
            <div className="period-control-inner">
              {WATCHLIST_PERIODS.map(p => (
                <button key={p} onClick={() => setPeriod(p)} className={`period-pill ${period === p ? 'period-pill-active' : ''}`}>{p}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {failed && (
        <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-[16px] border border-amber-200/70 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/10 px-4 py-3 text-[12px] font-semibold text-amber-800 dark:text-amber-300">
          <span>{rows.length ? 'Showing last saved prices' : 'Market data unavailable'}</span>
          <button onClick={() => setAttempt(n => n + 1)} className="font-bold underline underline-offset-2">Retry</button>
        </div>
      )}

      {rows.length === 0 ? (
        !failed && <EmptyState />
      ) : (
        <>
          <div className="rounded-[22px] overflow-hidden mb-5" style={cardStyle}>
            <PairTable
              rows={rows}
              period={period}
              onSelect={setSelectedTicker}
              lead={h => <WatchlistToggle active={isPinned(h.ticker)} onClick={e => { e.stopPropagation(); toggle(h.ticker) }} />}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3">
            {WATCHLIST_PERIODS.map(p => {
              const { rets, avg, up } = stat(p)
              const pos = avg !== null && avg >= 0
              const active = p === period
              return (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className="rounded-[18px] sm:rounded-[20px] p-3 sm:p-4 text-left transition-colors duration-150 min-w-0"
                  style={active ? {
                    background: avg === null ? '#0f172a' : pos ? '#052e16' : '#4c0519',
                    border: `1px solid ${avg === null ? '#0f172a' : pos ? '#14532d' : '#881337'}`,
                    boxShadow: pos ? '0 4px 16px rgba(5,46,22,0.35)' : '0 4px 16px rgba(76,5,25,0.35)',
                  } : cardStyle}
                >
                  <p className="text-[9px] font-bold tracking-[0.09em] uppercase mb-2 text-slate-400 dark:text-slate-500">{p}</p>
                  <p className={`font-mono text-[18px] sm:text-[22px] font-bold leading-none tabular-nums mb-2 truncate ${
                    avg === null ? 'text-slate-300 dark:text-slate-600'
                      : pos ? (active ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400')
                      : (active ? 'text-rose-400' : 'text-rose-600 dark:text-rose-400')
                  }`}>
                    {avg !== null ? formatPct(avg) : '—'}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {avg !== null && (pos
                      ? <TrendingUpIcon size={11} className={active ? 'text-emerald-400' : 'text-emerald-500'} />
                      : <TrendingDownIcon size={11} className="text-rose-400" />)}
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                      {rets.length > 0 ? `${up}↑ ${rets.length - up}↓` : 'No data'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}

      <p className="text-center text-[10px] text-slate-300 dark:text-slate-600 mt-5 tracking-wide">
        EAGLEVIEWFX V{APP_VERSION}
      </p>

      {selectedTicker && (
        <TickerModal
          holding={selectedTicker}
          sectorName={selectedTicker.sectors?.name ?? ''}
          onClose={() => setSelectedTicker(null)}
        />
      )}
    </div>
  )
}

function WatchlistToggle({ active, onClick }: { active: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-full transition-all ${
        active
          ? 'text-amber-400 hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10'
          : 'text-slate-300 dark:text-slate-600 hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10'
      }`}
      aria-label={active ? 'Remove from watchlist' : 'Add to watchlist'}
      aria-pressed={active}
    >
      <BookmarkIcon size={14} filled={active} />
    </button>
  )
}

function EmptyState() {
  return (
    <div className="text-center py-12">
      <div className="w-14 h-14 rounded-[18px] bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 flex items-center justify-center mx-auto mb-4 shadow-sm">
        <BookmarkIcon size={24} className="text-slate-200 dark:text-slate-700" />
      </div>
      <p className="text-slate-700 dark:text-slate-300 font-bold text-[15px]">Nothing saved yet</p>
    </div>
  )
}
