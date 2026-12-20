import { NextRequest, NextResponse } from 'next/server'
import { getFxData } from '@/lib/fx-data'

export const revalidate = 300

// Edge-cached for five minutes: repeat opens never wake the function on the free plan.
const CACHE = 'public, s-maxage=300, stale-while-revalidate=900'

export async function GET(req: NextRequest) {
  const { holdings, sectors } = await getFxData()
  const sector = req.nextUrl.searchParams.get('sector')
  const tickers = req.nextUrl.searchParams.get('tickers')
  let rows = holdings
  if (sector) rows = rows.filter(h => h.sector_id === Number(sector))
  if (tickers) {
    // Watchlist: one row per pair, signed for the pair itself (base currency).
    // Currency views carry the quote-side rows with inverted signs; mixing them
    // in made every pinned pair read as its absolute return.
    const set = new Set(tickers.split(',').slice(0, 24).map(t => t.trim().toUpperCase()).filter(t => /^[A-Z]{6}$/.test(t)))
    rows = rows.filter(h => set.has(h.ticker) && h.sign !== -1)
  }
  return NextResponse.json({ holdings: rows, sectors }, { headers: { 'Cache-Control': holdings.length ? CACHE : 'no-store' } })
}
