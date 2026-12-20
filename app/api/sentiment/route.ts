import { NextResponse } from 'next/server'
import { getFxData } from '@/lib/fx-data'
import { periodTone, PERIOD_LABELS } from '@/lib/types'
import type { Period } from '@/lib/types'

// Never prerendered: an empty answer must not be frozen in at build time. The CDN header below
// gives the same five-minute sharing as the pages.
export const dynamic = 'force-dynamic'

// A few bytes per period instead of the full holdings payload the nav used to pull.
export async function GET() {
  const { sectors, holdings } = await getFxData()
  if (!holdings.length) return NextResponse.json({ error: 'Market data unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  const periods: Record<string, 'bull' | 'bear' | 'neutral'> = {}
  for (const p of Object.keys(PERIOD_LABELS) as Period[]) {
    periods[p] = periodTone(sectors, p)
  }
  return NextResponse.json({ periods }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' } })
}
