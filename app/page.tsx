import SectorGrid from '@/components/SectorGrid'
import { getFxData } from '@/lib/fx-data'
export const revalidate = 300
export default async function Page() {
  const { sectors, benchmarks, snapshots } = await getFxData()
  return <main className="min-h-dvh"><SectorGrid sectors={sectors} benchmarks={benchmarks} snapshots={snapshots} /></main>
}
