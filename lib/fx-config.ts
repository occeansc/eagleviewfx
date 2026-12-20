// EagleViewFX static configuration. Pure data and helpers: safe to import from
// both server and client code (no fetching here).

export const PAIRS = [
  ['AUDJPY','Australian Dollar / Japanese Yen'],['AUDUSD','Australian Dollar / U.S. Dollar'],
  ['EURGBP','Euro / British Pound'],['EURJPY','Euro / Japanese Yen'],
  ['GBPJPY','British Pound / Japanese Yen'],['GBPUSD','British Pound / U.S. Dollar'],
  ['USDJPY','U.S. Dollar / Japanese Yen'],['EURUSD','Euro / U.S. Dollar'],
  ['USDCAD','U.S. Dollar / Canadian Dollar'],
] as const

export const CURRENCIES = [
  ['USD','U.S. Dollar'],['EUR','Euro'],['GBP','British Pound'],
  ['JPY','Japanese Yen'],['AUD','Australian Dollar'],['CAD','Canadian Dollar'],
] as const

export const PULSE = [
  ['^GSPC','S&P 500'],['^IXIC','Nasdaq'],['BTC-USD','BTC'],
  ['DX-Y.NYB','DXY'],['CL=F','WTI'],['GC=F','Gold'],
] as const

export type PairSymbol = typeof PAIRS[number][0]
export type CurrencyCode = typeof CURRENCIES[number][0]

export const PAIR_NAMES: Record<string, string> = Object.fromEntries(PAIRS)

export const isPair = (t: string): t is PairSymbol => PAIRS.some(p => p[0] === t)
export const yahooSymbol = (t: string) => (isPair(t) ? `${t}=X` : t)
export const splitPair = (pair: string): [string, string] => [pair.slice(0, 3), pair.slice(3, 6)]

/** One pip: 0.01 for JPY-quoted pairs, 0.0001 otherwise. */
export const pipSize = (pair: string) => (pair.endsWith('JPY') ? 0.01 : 0.0001)
/** Quoted decimal places: 3 for JPY-quoted pairs, 5 otherwise. */
export const pairDecimals = (pair: string) => (pair.endsWith('JPY') ? 3 : 5)

export type PairKind = 'Major' | 'Cross' | 'Yen cross'
export function pairKind(pair: string): PairKind {
  const [base, quote] = splitPair(pair)
  if (base === 'USD' || quote === 'USD') return 'Major'
  return base === 'JPY' || quote === 'JPY' ? 'Yen cross' : 'Cross'
}

/** The trading centre whose hours drive each currency. */
export const HOME_SESSION: Record<string, 'Sydney' | 'Tokyo' | 'London' | 'New York'> = {
  AUD: 'Sydney', JPY: 'Tokyo', EUR: 'London', GBP: 'London', USD: 'New York', CAD: 'New York',
}

/** Sessions in which a pair is most active: the home sessions of its two currencies. */
export function pairSessions(pair: string): string[] {
  const [base, quote] = splitPair(pair)
  return Array.from(new Set([HOME_SESSION[base], HOME_SESSION[quote]].filter(Boolean)))
}

export const currencyCode = (sectorName: string) => sectorName.slice(0, 3)
