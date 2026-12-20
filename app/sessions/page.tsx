import type { Metadata } from 'next'
import SessionsClient from './SessionsClient'
import { getCalendar } from '@/lib/calendar'

export const metadata: Metadata = { title: 'Sessions' }
// Sessions are computed in the browser; the calendar is fetched once per 15 minutes.
export const revalidate = 900

export default async function SessionsPage() {
  const events = await getCalendar()
  // A failed refresh keeps the last good page; only the build (and a first-ever miss) shows the empty state.
  if (events === null && process.env.NEXT_PHASE !== 'phase-production-build') throw new Error('Calendar unavailable')
  return <main className="min-h-dvh"><SessionsClient events={events} /></main>
}
