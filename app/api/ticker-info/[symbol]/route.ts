import { NextRequest, NextResponse } from 'next/server'
import { PAIR_NAMES, isPair, pairKind, pipSize, pairSessions } from '@/lib/fx-config'
import type { PairKind } from '@/lib/fx-config'
import { fetchPairSeries } from '@/lib/fx-data'
import { computePairStats } from '@/lib/fx-stats'
import type { PairStats } from '@/lib/fx-stats'

export interface TickerInfo {
  description: string
  kind:        PairKind
  pip:         number
  sessions:    string[]
  /** Null when the provider is unavailable; the modal shows N/A tiles. */
  stats:       PairStats | null
}

// Same 5-minute freshness as the dashboard; the CDN absorbs repeat opens.
const CACHE = 'public, s-maxage=300, stale-while-revalidate=900'

export async function GET(_req: NextRequest, { params }: { params: { symbol: string } }) {
  const symbol = params.symbol.toUpperCase()
  if (!isPair(symbol)) {
    return NextResponse.json({ error: 'unknown pair' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=3600' } })
  }
  const series = await fetchPairSeries(symbol)
  const kind = pairKind(symbol)
  const sessions = pairSessions(symbol)
  const pip = pipSize(symbol)
  const body: TickerInfo = {
    description: `${PAIR_NAMES[symbol]}. A ${kind.toLowerCase()} pair where one pip is ${pip}. Most active during the ${sessions.join(' and ')} ${sessions.length > 1 ? 'sessions' : 'session'}.`,
    kind, pip, sessions,
    stats: series ? computePairStats(symbol, series) : null,
  }
  // Do not let a provider failure get pinned in the CDN.
  return NextResponse.json(body, { headers: { 'Cache-Control': series ? CACHE : 'no-store' } })
}
