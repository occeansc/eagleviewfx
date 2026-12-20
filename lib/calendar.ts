// High-impact economic calendar for the six currencies the app tracks.
// Source: the public weekly calendar JSON (title, currency, ISO time with offset, impact,
// forecast, previous). Nothing is estimated here: a field the feed leaves blank stays blank.

export const CALENDAR_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json'
export const CALENDAR_CURRENCIES = ['AUD', 'CAD', 'EUR', 'GBP', 'JPY', 'USD'] as const

export interface CalendarEvent {
  id:       string
  ts:       number            // epoch ms
  currency: string
  title:    string
  forecast: string | null
  previous: string | null
}

const clean = (v: unknown): string | null => {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t : null
}

/** Keeps only high-impact events for tracked currencies, sorted by time, de-duplicated. */
export function parseCalendar(raw: unknown): CalendarEvent[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: CalendarEvent[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const e = r as Record<string, unknown>
    if (clean(e.impact)?.toLowerCase() !== 'high') continue
    const currency = clean(e.country)?.toUpperCase() ?? ''
    if (!(CALENDAR_CURRENCIES as readonly string[]).includes(currency)) continue
    const title = clean(e.title)
    const date  = clean(e.date)
    if (!title || !date) continue
    const ts = Date.parse(date)
    if (!Number.isFinite(ts)) continue
    const id = `${ts}-${currency}-${title}`
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ id, ts, currency, title, forecast: clean(e.forecast), previous: clean(e.previous) })
  }
  return out.sort((a, b) => a.ts - b.ts || a.currency.localeCompare(b.currency))
}

/** One request, cached for 15 minutes. Returns null when the feed cannot be read. */
export async function getCalendar(): Promise<CalendarEvent[] | null> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 5000)
  try {
    const res = await fetch(CALENDAR_URL, { signal: ctl.signal, next: { revalidate: 900 }, headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    return parseCalendar(await res.json())
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Calendar-day key ("2026-12-21") of an instant in a zone. */
export function dayKey(ts: number, tz: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts)
  return p
}
