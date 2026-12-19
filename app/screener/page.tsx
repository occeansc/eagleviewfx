import type { Metadata } from 'next'
import ScreenerClient from './ScreenerClient'
import { getFxData } from '@/lib/fx-data'
export const metadata: Metadata = { title: 'Screener' }
export const revalidate = 300
export default async function ScreenerPage() {
  const { holdings, sectors } = await getFxData()
  // Screener lists each pair once, under its base currency
  const seen = new Set<string>()
  const rows = holdings.filter(h => h.ticker.startsWith(h.sectors.name.split(' ')[0]) && !seen.has(h.ticker) && seen.add(h.ticker))
  return <main className="min-h-dvh"><ScreenerClient holdings={rows} sectors={sectors.map(s=>({id:s.id,name:s.name}))} /></main>
}
