import type { Metadata } from 'next'
import ScreenerClient from './ScreenerClient'
import { getFxData } from '@/lib/fx-data'
import { assertFeed } from '@/lib/feed'

export const metadata: Metadata = { title: 'Screener' }
export const revalidate = 300

export default async function ScreenerPage() {
  const { holdings } = await getFxData()
  assertFeed(holdings.length)
  // One row per pair, signed in the pair's own direction (base currency).
  const rows = holdings.filter(h => h.sign !== -1)
  return <main className="min-h-dvh"><ScreenerClient holdings={rows} /></main>
}
