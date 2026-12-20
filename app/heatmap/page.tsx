import type { Metadata } from 'next'
import HeatmapClient from './HeatmapClient'
import { getFxData } from '@/lib/fx-data'
import { assertFeed } from '@/lib/feed'

export const metadata: Metadata = { title: 'Heatmap' }
export const revalidate = 300

export default async function HeatmapPage() {
  const { sectors, benchmarks, holdings } = await getFxData()
  assertFeed(holdings.length)
  return <main className="min-h-dvh"><HeatmapClient sectors={sectors} benchmarks={benchmarks} /></main>
}
