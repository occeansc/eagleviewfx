'use client'
import { useEffect, useMemo, useState } from 'react'
import { CalendarIcon, SunIcon, MoonIcon } from '@/components/Icons'
import {
  SESSIONS, sessionStatus, nextOverlap, formatCountdown, formatClock, zoneLabel, weekendClosed,
} from '@/lib/sessions'
import { APP_VERSION } from '@/lib/version'
import { dayKey, type CalendarEvent } from '@/lib/calendar'

// Every time on this page is New York time (EST or EDT). The session windows follow each
// market's own clock, so London and Sydney shift against New York whenever their clocks change.
const TZ = 'America/New_York'
const OVERLAPS: [number, number][] = [[0, 1], [1, 2], [2, 3]]   // Sydney·Tokyo, Tokyo·London, London·New York

const cardStyle = { background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-glass)' }

export default function SessionsClient({ events }: { events: CalendarEvent[] | null }) {
  const [now, setNow] = useState<Date | null>(null)
  const tz = TZ

  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const rows = useMemo(() => SESSIONS.map(s => {
    if (!now) return { ...s, st: null }
    return { ...s, st: sessionStatus(s, now) }
  }), [now])

  const overlaps = useMemo(() => now
    ? OVERLAPS.map(([a, b]) => ({ a: SESSIONS[a], b: SESSIONS[b], o: nextOverlap(SESSIONS[a], SESSIONS[b], now) }))
    : [], [now])

  const days = useMemo(() => {
    if (!now || !events) return []
    const today = dayKey(now.getTime(), tz)
    const map = new Map<string, CalendarEvent[]>()
    events.forEach(e => {
      const k = dayKey(e.ts, tz)
      if (k < today) return
      map.set(k, [...(map.get(k) ?? []), e])
    })
    return Array.from(map.entries()).map(([key, list]) => ({ key, today: key === today, list }))
  }, [events, now, tz])
  const nextEvent = now && events ? events.find(e => e.ts > now.getTime()) : undefined

  const closedForWeekend = now ? weekendClosed(now) : false
  const liquidityPeak = overlaps.find(x => x.a.name === 'London' && x.o?.active)
  const nextOpen = rows.filter(r => r.st && !r.st.open).sort((x, y) => x.st!.msToChange - y.st!.msToChange)[0]
  const subtitle = !now ? ' '
    : closedForWeekend ? `Weekend, markets closed${nextOpen ? ` · ${nextOpen.name} opens in ${formatCountdown(nextOpen.st!.msToChange)}` : ''}`
    : liquidityPeak ? 'London and New York overlap, peak liquidity'
    : `New York time · ${zoneLabel(now, tz)}`

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-8">
      <div className="mb-5 sm:mb-6 pr-14 sm:pr-0">
        <h2 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">Sessions</h2>
        <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-0.5 min-h-[18px]">{subtitle}</p>
      </div>

      <div className="rounded-[18px] overflow-hidden divide-y divide-slate-50 dark:divide-white/5" style={cardStyle}>
        {rows.map(s => {
          const st = s.st
          return (
            <div key={s.name} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-bold px-1.5 py-1 rounded-[8px] bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-white/20 shrink-0">{s.name.slice(0, 3).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{s.name}</p>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate tabular-nums">
                    {st ? `${formatClock(st.window.start, tz)} to ${formatClock(st.window.end, tz)} ${zoneLabel(now!, tz)}` : '—'} · {s.pairs.join(' · ')}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {st?.open
                    ? <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/50 dark:border-amber-500/25 px-2 py-1 rounded-full"><SunIcon size={9} /> OPEN</span>
                    : <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-200/50 dark:border-sky-500/25 px-2 py-1 rounded-full"><MoonIcon size={9} /> CLOSED</span>}
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {st ? (st.open ? `closes in ${formatCountdown(st.msToChange)}` : `opens in ${formatCountdown(st.msToChange)}`) : ' '}
                  </span>
                </div>
              </div>
              {st?.open && st.progress !== null && (
                <div className="mt-2.5 h-1 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden" role="progressbar" aria-label={`${s.name} session elapsed`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(st.progress * 100)}>
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" style={{ width: `${Math.round(st.progress * 100)}%` }} />
                </div>
              )}
            </div>
          )
        })}
      </div>

      <p className="text-[9px] font-bold tracking-[0.10em] uppercase text-slate-400 dark:text-slate-500 mt-6 mb-2 px-0.5">Overlaps · deepest liquidity</p>
      <div className="rounded-[18px] overflow-hidden divide-y divide-slate-50 dark:divide-white/5" style={cardStyle}>
        {overlaps.map(({ a, b, o }) => (
          <div key={a.name + b.name} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{a.name} · {b.name}</p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate tabular-nums">
                {o && now ? `${formatClock(o.start, tz)} to ${formatClock(o.end, tz)} ${zoneLabel(now, tz)}` : '—'}
              </p>
            </div>
            {o && now && (
              o.active
                ? <span className="text-[9px] font-bold tracking-wide bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-500/25 px-2 py-1 rounded-full shrink-0">NOW · {formatCountdown(o.end.getTime() - now.getTime())} left</span>
                : <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">in {formatCountdown(o.start.getTime() - now.getTime())}</span>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-baseline justify-between mt-6 mb-2 px-0.5">
        <p className="text-[9px] font-bold tracking-[0.10em] uppercase text-slate-400 dark:text-slate-500">High-impact news</p>
        {now && nextEvent && <p className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums truncate ml-3">Next in {formatCountdown(nextEvent.ts - now.getTime())}</p>}
      </div>
      {events === null ? (
        <div className="rounded-[18px] px-4 py-6 text-center text-[12px] text-slate-400 dark:text-slate-500" style={cardStyle}>News calendar unavailable</div>
      ) : now && days.length === 0 ? (
        <div className="rounded-[18px] px-4 py-6 text-center text-[12px] text-slate-400 dark:text-slate-500" style={cardStyle}>No high-impact news left this week</div>
      ) : (
        <div className="space-y-3">
          {days.map(d => (
            <div key={d.key} className="rounded-[18px] overflow-hidden" style={cardStyle}>
              <p className="px-4 pt-3 pb-1.5 text-[10px] font-bold tracking-wide text-slate-500 dark:text-slate-400">
                {d.today ? 'Today · ' : ''}{new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'short', day: 'numeric' }).format(d.list[0].ts)}
              </p>
              <div className="divide-y divide-slate-100/80 dark:divide-white/5">
                {d.list.map(e => {
                  const ms = now ? e.ts - now.getTime() : 1
                  const done = ms <= 0
                  const soon = !done && ms <= 3_600_000
                  return (
                    <div key={e.id} className={`flex items-center gap-3 px-4 py-2.5 ${done ? 'opacity-50' : ''}`}>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 w-11 shrink-0">{formatClock(new Date(e.ts), tz)}</span>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[7px] bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-white/15 shrink-0">{e.currency}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{e.title}</p>
                        {(e.forecast || e.previous) && (
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate tabular-nums">
                            {[e.forecast && `Forecast ${e.forecast}`, e.previous && `Previous ${e.previous}`].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      {soon && <span className="text-[9px] font-bold tracking-wide bg-gold-400/15 text-gold-700 dark:text-gold-300 border border-gold-500/30 px-2 py-1 rounded-full shrink-0 tabular-nums">in {formatCountdown(ms)}</span>}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
        <span>EagleViewFX v{APP_VERSION}</span>
        <span className="flex items-center gap-1"><CalendarIcon size={10} /> {now ? zoneLabel(now, tz) : 'ET'}</span>
      </div>
    </div>
  )
}
