import SectorGrid from '@/components/SectorGrid'
import { getFxData } from '@/lib/fx-data'
import { assertFeed } from '@/lib/feed'

export const revalidate = 300

export default async function Page() {
  const { sectors, benchmarks, snapshots, holdings } = await getFxData()
  assertFeed(holdings.length)
  return <main className="min-h-dvh"><SectorGrid sectors={sectors} benchmarks={benchmarks} snapshots={snapshots} /></main>
}
