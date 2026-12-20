// FX trading sessions. Pure, DST-safe time maths (Intl only, no date library).
// Every session is judged on ITS OWN local weekday and clock, so Sydney's Monday
// morning (still Sunday evening in the Americas) counts as open and a Friday
// close is never mistaken for a weekend.

export interface SessionDef {
  name:  'Sydney' | 'Tokyo' | 'London' | 'New York'
  tz:    string
  open:  number          // local hour
  close: number          // local hour
  pairs: string[]
}

export const SESSIONS: SessionDef[] = [
  { name: 'Sydney',   tz: 'Australia/Sydney', open: 8, close: 17, pairs: ['AUDJPY', 'AUDUSD'] },
  { name: 'Tokyo',    tz: 'Asia/Tokyo',       open: 9, close: 18, pairs: ['USDJPY', 'EURJPY', 'GBPJPY', 'AUDJPY'] },
  { name: 'London',   tz: 'Europe/London',    open: 8, close: 17, pairs: ['EURGBP', 'GBPUSD', 'EURUSD'] },
  { name: 'New York', tz: 'America/New_York', open: 8, close: 17, pairs: ['EURUSD', 'GBPUSD', 'USDCAD', 'AUDUSD'] },
]

interface Parts { y: number; m: number; d: number; h: number; min: number; s: number; weekday: number }

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function formatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
    })
    fmtCache.set(tz, f)
  }
  return f
}
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Wall-clock parts of an instant in a time zone. */
export function tzParts(tz: string, date: Date): Parts {
  const o: Record<string, string> = {}
  for (const p of formatter(tz).formatToParts(date)) o[p.type] = p.value
  return {
    y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, min: +o.minute, s: +o.second,
    weekday: WEEKDAYS.indexOf(o.weekday),
  }
}

/** Offset of `tz` from UTC at an instant, in ms (positive east of UTC). */
export function tzOffsetMs(tz: string, date: Date): number {
  const p = tzParts(tz, date)
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s)
  return asUtc - (date.getTime() - date.getMilliseconds())
}

/** The instant at which the wall clock in `tz` reads `hour`:00 on a civil date. */
export function zonedInstant(tz: string, y: number, m: number, d: number, hour: number): Date {
  const guess = Date.UTC(y, m - 1, d, hour)
  const off1 = tzOffsetMs(tz, new Date(guess))
  const t1 = guess - off1
  const off2 = tzOffsetMs(tz, new Date(t1))
  return new Date(off1 === off2 ? t1 : guess - off2)
}

const isWeekday = (wd: number) => wd >= 1 && wd <= 5
/** Civil date `k` days after (y, m, d), as parts plus its weekday. */
function civilPlus(y: number, m: number, d: number, k: number) {
  const dt = new Date(Date.UTC(y, m - 1, d + k))
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), weekday: dt.getUTCDay() }
}

export interface Window { start: Date; end: Date }

/** Open/close windows of a session on its next `days` local weekdays, starting from today. */
export function sessionWindows(def: SessionDef, now: Date, fromDay = -1, toDay = 7): Window[] {
  const today = tzParts(def.tz, now)
  const out: Window[] = []
  for (let k = fromDay; k <= toDay; k++) {
    const c = civilPlus(today.y, today.m, today.d, k)
    if (!isWeekday(c.weekday)) continue
    out.push({
      start: zonedInstant(def.tz, c.y, c.m, c.d, def.open),
      end:   zonedInstant(def.tz, c.y, c.m, c.d, def.close),
    })
  }
  return out
}

export interface SessionStatus {
  open:     boolean
  /** Current window when open, otherwise the next one. */
  window:   Window
  /** 0 … 1 through the current window, only when open. */
  progress: number | null
  /** Milliseconds until the session next opens (closed) or closes (open). */
  msToChange: number
}

export function sessionStatus(def: SessionDef, now: Date): SessionStatus {
  const t = now.getTime()
  const windows = sessionWindows(def, now)
  const current = windows.find(w => t >= w.start.getTime() && t < w.end.getTime())
  if (current) {
    return {
      open: true, window: current,
      progress: (t - current.start.getTime()) / (current.end.getTime() - current.start.getTime()),
      msToChange: current.end.getTime() - t,
    }
  }
  const next = windows.find(w => w.start.getTime() > t)!
  return { open: false, window: next, progress: null, msToChange: next.start.getTime() - t }
}

/** The current or next overlap of two sessions, or null. */
export function nextOverlap(a: SessionDef, b: SessionDef, now: Date): (Window & { active: boolean }) | null {
  const t = now.getTime()
  let best: Window | null = null
  for (const wa of sessionWindows(a, now)) {
    for (const wb of sessionWindows(b, now)) {
      const start = Math.max(wa.start.getTime(), wb.start.getTime())
      const end = Math.min(wa.end.getTime(), wb.end.getTime())
      if (end > start && end > t && (!best || start < best.start.getTime())) {
        best = { start: new Date(start), end: new Date(end) }
      }
    }
  }
  return best ? { ...best, active: t >= best.start.getTime() } : null
}

/** "2h 10m", "45m", "3d 4h". */
export function formatCountdown(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000))
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m`
}

/** "14:00" in a time zone, 24 h. */
export function formatClock(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
}

/** Short zone name for display ("EST" or "EDT" in New York, following daylight saving). */
export function zoneLabel(date: Date, tz: string): string {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
    .formatToParts(date).find(p => p.type === 'timeZoneName')
  return part?.value ?? tz
}

/** Whether the FX market as a whole is closed (every session shut for the weekend). */
export function weekendClosed(now: Date): boolean {
  return SESSIONS.every(s => !sessionStatus(s, now).open) && (() => {
    const ny = tzParts('America/New_York', now)
    // FX closes Friday 17:00 New York and reopens Sunday 17:00 New York.
    return ny.weekday === 6 || (ny.weekday === 5 && ny.h >= 17) || (ny.weekday === 0 && ny.h < 17)
  })()
}
