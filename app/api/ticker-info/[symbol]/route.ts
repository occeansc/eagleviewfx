import { NextRequest, NextResponse } from 'next/server'
export interface TickerInfo { description:string|null; industry:string|null; employees:number|null; country:string|null; website:string|null; marketCap:string|null; peRatio:number|null; week52High:number|null; priceToBook:number|null; twoHundredDayAverage:number|null; nextEarnings:string|null; earningsTime:'bmo'|'amc'|'unspecified'|null }
const NAMES: Record<string,string> = {
  AUDJPY:'Australian Dollar / Japanese Yen', AUDUSD:'Australian Dollar / U.S. Dollar',
  EURGBP:'Euro / British Pound', EURJPY:'Euro / Japanese Yen', GBPJPY:'British Pound / Japanese Yen',
  GBPUSD:'British Pound / U.S. Dollar', USDJPY:'U.S. Dollar / Japanese Yen',
  EURUSD:'Euro / U.S. Dollar', USDCAD:'U.S. Dollar / Canadian Dollar',
}
export async function GET(_req: NextRequest, { params }: { params: { symbol: string } }) {
  const symbol = params.symbol.toUpperCase()
  const name = NAMES[symbol]
  return NextResponse.json({
    description: name ? `${name}. Tracked in EagleViewFX with period returns, currency strength and session context.` : null,
    industry: 'Foreign exchange', employees: null, country: null, website: null,
    marketCap: null, peRatio: null, week52High: null, priceToBook: null,
    twoHundredDayAverage: null, nextEarnings: null, earningsTime: null,
  })
}
