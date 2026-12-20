// FX statistics: pure maths on offline fixtures. No network, no live-data claims.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const stats = load('lib/fx-stats.ts')
const cfg = load('lib/fx-config.ts')

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`)
const flat = (n, v) => Array(n).fill(v)

test('pip size and quote decimals follow the JPY convention', () => {
  assert.equal(cfg.pipSize('USDJPY'), 0.01)
  assert.equal(cfg.pipSize('AUDJPY'), 0.01)
  assert.equal(cfg.pipSize('EURUSD'), 0.0001)
  assert.equal(cfg.pairDecimals('GBPJPY'), 3)
  assert.equal(cfg.pairDecimals('EURGBP'), 5)
  assert.equal(cfg.yahooSymbol('EURUSD'), 'EURUSD=X')
  assert.equal(cfg.yahooSymbol('^GSPC'), '^GSPC')
  assert.equal(cfg.pairKind('EURUSD'), 'Major')
  assert.equal(cfg.pairKind('EURGBP'), 'Cross')
  assert.equal(cfg.pairKind('GBPJPY'), 'Yen cross')
  assert.equal(cfg.PAIRS.length, 9)
  assert.equal(new Set(cfg.PAIRS.map(p => p[0])).size, 9)
})

test('every pair is built from two listed currencies', () => {
  const codes = new Set(cfg.CURRENCIES.map(c => c[0]))
  assert.equal(codes.size, 6)
  for (const [pair] of cfg.PAIRS) {
    const [a, b] = cfg.splitPair(pair)
    assert.ok(codes.has(a) && codes.has(b) && a !== b, pair)
  }
})

test('ATR is Wilder-smoothed over completed sessions and ignores the live bar', () => {
  const n = 40
  const close = flat(n, 1), high = flat(n, 1.01), low = flat(n, 0.99)
  near(stats.wilderAtr(high, low, close, 14), 0.02)
  // A huge range on the latest (live) bar must not move the figure.
  high[n - 1] = 1.5; low[n - 1] = 0.5
  near(stats.wilderAtr(high, low, close, 14), 0.02)
  // A gap counts: true range uses the previous close.
  const g = stats.wilderAtr([1, 1.1, 1.1, 1.1, 1.1, 1.1], [1, 1.1, 1.1, 1.1, 1.1, 1.1], [1, 1.1, 1.1, 1.1, 1.1, 1.1], 3)
  assert.ok(g > 0)
  assert.equal(stats.wilderAtr([1, 1], [1, 1], [1, 1], 14), null)
  assert.equal(stats.wilderAtr(flat(5, 1), flat(5, 1), flat(6, 1), 2), null)
})

test('realised volatility annualises daily log returns and needs a full window', () => {
  assert.equal(stats.realizedVol(flat(30, 1.1), 20), 0)
  const close = [1]
  for (let i = 1; i < 30; i++) close.push(close[i - 1] * (i % 2 ? 1.01 : 1 / 1.01))
  const v = stats.realizedVol(close, 20)
  const r = Math.log(1.01)
  // returns alternate +r / −r: mean 0, sample sd = r·sqrt(20/19)
  near(v, r * Math.sqrt(20 / 19) * Math.sqrt(252) * 100, 1e-6)
  assert.equal(stats.realizedVol([1, 1.1], 20), null)
  assert.equal(stats.realizedVol([...flat(25, 1), -1, 1], 5), null)
})

test('moving average needs the full window', () => {
  assert.equal(stats.movingAverage([1, 2, 3], 5), null)
  near(stats.movingAverage([1, 2, 3, 4, 5], 5), 3)
  near(stats.movingAverage([9, 9, 1, 2, 3], 3), 2)
})

function fixture(len = 260, step = 0.001) {
  const ts = [], high = [], low = [], close = []
  for (let i = 0; i < len; i++) {
    const c = 1 + i * step
    ts.push(1_700_000_000 + i * 86400); close.push(c); high.push(c + 0.002); low.push(c - 0.002)
  }
  return { ts, high, low, close, price: close[len - 1], asOf: ts[len - 1] }
}

test('pair stats: pips, ranges, distance from averages and 52-week position', () => {
  const s = fixture()
  const st = stats.computePairStats('EURUSD', s)
  assert.equal(st.pip, 0.0001); assert.equal(st.decimals, 5)
  near(st.dayRangePips, 40, 1e-6)
  assert.ok(st.atr14Pips > 40 && st.atr14Pips < 200)
  near(st.dayRangeOfAtr, (40 / st.atr14Pips) * 100, 1e-6)
  const ma20 = s.close.slice(-20).reduce((a, b) => a + b) / 20
  near(st.ma20DistPct, (s.price / ma20 - 1) * 100, 1e-9)
  assert.ok(st.ma20DistPct > 0 && st.ma50DistPct > st.ma20DistPct && st.ma200DistPct > st.ma50DistPct)
  // Uptrend: price is within the 52W range's top
  assert.ok(st.rangePos52 > 95 && st.rangePos52 <= 100)
  assert.ok(st.high52 >= st.price && st.low52 < st.price)
  near(st.range1mPips, (Math.max(...s.high.slice(-21)) - Math.min(...s.low.slice(-21))) / 0.0001, 1e-6)
  assert.equal(st.asOf, new Date(s.asOf * 1000).toISOString())
})

test('JPY pairs measure in 0.01 pips', () => {
  const s = fixture(260, 0.1)
  s.close = s.close.map(c => c + 100); s.high = s.high.map(c => c + 100); s.low = s.low.map(c => c + 100); s.price += 100
  const st = stats.computePairStats('USDJPY', s)
  assert.equal(st.pip, 0.01); assert.equal(st.decimals, 3)
  near(st.dayRangePips, 0.004 / 0.01, 1e-6)
})

test('short history leaves unavailable stats null, never guessed', () => {
  const st = stats.computePairStats('EURUSD', fixture(30))
  assert.equal(st.ma200DistPct, null)
  assert.equal(st.ma50DistPct, null)
  assert.notEqual(st.ma20DistPct, null)
})

test('a quote beyond the stored range stretches the 52-week range', () => {
  const s = fixture(260); s.price = s.close[259] + 0.05
  const st = stats.computePairStats('EURUSD', s)
  assert.equal(st.high52, s.price); near(st.rangePos52, 100)
})

test('correlation: perfect, inverse and degenerate cases', () => {
  near(stats.pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1)
  near(stats.pearson([1, 2, 3, 4], [8, 6, 4, 2]), -1)
  assert.equal(stats.pearson([1, 1, 1], [1, 2, 3]), null)
  assert.equal(stats.pearson([1], [1]), null)
  assert.equal(stats.pearson([1, 2], [1]), null)
})

test('correlation by day uses only shared days, most recent window, and a minimum', () => {
  const a = new Map(), b = new Map()
  for (let d = 0; d < 100; d++) { a.set(d, Math.sin(d)); if (d % 2 === 0 || d > 60) b.set(d, 2 * Math.sin(d)) }
  near(stats.correlateByDay(a, b, 60, 30), 1)
  assert.equal(stats.correlateByDay(a, b, 60, 80), null)
  assert.equal(stats.correlateByDay(new Map(), b), null)
})
