import { NextRequest, NextResponse } from 'next/server'
import { getFxData } from '@/lib/fx-data'
export const revalidate = 300
export async function GET(req: NextRequest) {
  const { holdings, sectors } = await getFxData()
  const sector = req.nextUrl.searchParams.get('sector')
  const tickers = req.nextUrl.searchParams.get('tickers')
  let rows = holdings
  if (sector) rows = rows.filter(h => h.sector_id === Number(sector))
  if (tickers) { const set = new Set(tickers.split(',')); rows = rows.filter(h => set.has(h.ticker)) }
  return NextResponse.json({ holdings: rows, sectors })
}
