// Data layer against deterministic synthetic Yahoo payloads (no network).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const cfg = load('lib/fx-config.ts')

const DAY = 86400
const END = Date.parse('2026-12-18T21:00:00Z') / 1000
const N = 420
const RATE = { AUDJPY: 0.0005, AUDUSD: 0.0004, EURGBP: -0.0002, EURJPY: 0.0003, GBPJPY: 0.0002, GBPUSD: -0.0001, USDJPY: 0.0001, EURUSD: 0.0002, USDCAD: -0.0003 }

function payload(symbol, rate, { bars = N, wiggle = 1 } = {}) {
  const timestamp = [], close = [], high = [], low = []
  for (let i = 0; i < bars; i++) {
    const c = 100 * Math.exp(rate * i + 0.002 * wiggle * Math.sin(i / 3))
    timestamp.push(END - (bars - 1 - i) * DAY); close.push(c); high.push(c * 1.001); low.push(c * 0.999)
  }
  return { chart: { result: [{ timestamp, meta: { symbol, regularMarketPrice: close[bars - 1], regularMarketTime: END }, indicators: { quote: [{ close, high, low }] } }] } }
}
const rateFor = sym => {
  const pair = sym.replace('=X', '')
  if (RATE[pair] !== undefined) return RATE[pair]
  return { '^GSPC': 0.0004, '^IXIC': 0.0005, 'BTC-USD': 0.001, 'DX-Y.NYB': 0.0001, 'CL=F': -0.0002, 'GC=F': 0.0003 }[sym] ?? 0
}

function withFetch(impl, fn) {
  const original = global.fetch
  global.fetch = impl
  return Promise.resolve().then(fn).finally(() => { global.fetch = original })
}
const fresh = () => load('lib/fx-data.ts', { './fx-config': cfg })   // new module state per test
const ok = async (url) => {
  const sym = decodeURIComponent(new URL(url).pathname.split('/').pop())
  return Response.json(payload(sym, rateFor(sym)))
}

test('parseSeries drops bad bars, needs 30 closes, keeps the quote inside the latest range', () => {
  const { parseSeries } = fresh()
  assert.equal(parseSeries(null), null)
  assert.equal(parseSeries(payload('EURUSD=X', 0.001, { bars: 20 })), null)
  const p = payload('EURUSD=X', 0.001, { bars: 60 })
  const q = p.chart.result[0].indicators.quote[0]
  q.close[10] = null; q.close[11] = 0; q.close[12] = NaN
  p.chart.result[0].meta.regularMarketPrice = q.close[59] * 1.01
  const s = parseSeries(p)
  assert.equal(s.close.length, 57)
  assert.ok(s.high[s.high.length - 1] >= s.price)
  assert.ok(s.high.every((h, i) => h >= s.close[i]) && s.low.every((l, i) => l <= s.close[i]))
  assert.equal(s.asOf, END)
})

test('percent moves: fixed look-backs and YTD from the last close of the previous year', () => {
  const { parseSeries, pctAt } = fresh()
  const s = parseSeries(payload('EURUSD=X', 0.001, { wiggle: 0 }))
  const last = s.close.length - 1
  assert.ok(Math.abs(pctAt(s, '1D') - (s.price / s.close[last - 1] - 1) * 100) < 1e-9)
  assert.ok(Math.abs(pctAt(s, '1M') - (s.price / s.close[last - 21] - 1) * 100) < 1e-9)
  const lastOf2025 = s.ts.map((t, i) => [new Date(t * 1000).getUTCFullYear(), i]).filter(([y]) => y === 2025).pop()[1]
  assert.ok(Math.abs(pctAt(s, 'YTD') - (s.price / s.close[lastOf2025] - 1) * 100) < 1e-9)
  assert.equal(pctAt(s, '1D', 0), null)
})

test('assembly: six currencies, nine pairs each under both currencies with opposite signs', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    assert.equal(d.sectors.length, 6)
    assert.equal(d.benchmarks.length, 6)
    assert.deepEqual(d.benchmarks.map(b => b.ticker), cfg.PULSE.map(p => p[0]))
    assert.equal(d.holdings.length, 18)
    for (const [pair] of cfg.PAIRS) {
      const rows = d.holdings.filter(h => h.ticker === pair)
      assert.equal(rows.length, 2, pair)
      const base = rows.find(r => r.sign === 1), quote = rows.find(r => r.sign === -1)
      assert.ok(base.sectors.name.startsWith(pair.slice(0, 3)) && quote.sectors.name.startsWith(pair.slice(3)))
      assert.ok(Math.abs(base.day_pct + quote.day_pct) < 1e-12)
      assert.ok(Math.abs(base.quarter_pct + quote.quarter_pct) < 1e-12)
      assert.equal(base.pip, pair.endsWith('JPY') ? 0.01 : 0.0001)
      assert.equal(base.decimals, pair.endsWith('JPY') ? 3 : 5)
      assert.ok(base.atr_pips > 0)
    }
    assert.equal(d.holdings.filter(h => h.sign !== -1).length, 9)
    assert.equal(new Set(d.holdings.filter(h => h.sign !== -1).map(h => h.ticker)).size, 9)
  })
})

test('currency strength is the equal-weighted mean of signed pair moves', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    for (const sec of d.sectors) {
      const rows = d.holdings.filter(h => h.sector_id === sec.id)
      const mean = rows.reduce((a, h) => a + h.month_pct, 0) / rows.length
      assert.ok(Math.abs(sec.month_pct - mean) < 1e-9, sec.name)
      assert.equal(sec.stock_count, rows.length)
    }
    // Every currency's strength sums to ~0 only when equally paired; JPY (4 pairs) and CAD (1 pair) differ in count.
    assert.equal(d.holdings.filter(h => h.sector_id === d.sectors.find(s => s.name.startsWith('CAD')).id).length, 1)
    assert.equal(d.holdings.filter(h => h.sector_id === d.sectors.find(s => s.name.startsWith('JPY')).id).length, 4)
    const yen = d.sectors.find(s => s.name.startsWith('JPY'))
    assert.ok(yen.month_pct < 0, 'every JPY cross rose, so the yen weakened')
  })
})

test('ranks are 1..6 per period and follow strength; rank change compares with the previous session', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    const ranked = [...d.sectors].sort((a, b) => a.quarter_rank - b.quarter_rank)
    assert.deepEqual(ranked.map(s => s.quarter_rank), [1, 2, 3, 4, 5, 6])
    for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].quarter_pct >= ranked[i].quarter_pct)
    for (const s of d.sectors) assert.ok(Number.isInteger(s.quarter_rank_change))
  })
})

test('strongest and weakest cross come from the currency\'s own pair rows', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    const aud = d.sectors.find(s => s.name.startsWith('AUD'))
    const c = aud.crosses['1M']
    const rows = d.holdings.filter(h => h.sector_id === aud.id)
    assert.equal(c.best.pct, Math.max(...rows.map(r => r.month_pct)))
    assert.equal(c.worst.pct, Math.min(...rows.map(r => r.month_pct)))
    assert.equal(c.best.pair.includes(c.best.vs), true)
    const cad = d.sectors.find(s => s.name.startsWith('CAD'))
    assert.ok(cad.crosses['1M'].best); assert.equal(cad.crosses['1M'].worst, null)
  })
})

test('correlation uses the 60 most recent shared sessions and stays within -1..1', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    for (const s of d.sectors) for (const t of cfg.PULSE.map(p => p[0])) {
      const v = s.correlation[t]
      assert.ok(v === null || (v >= -1 && v <= 1), `${s.name} ${t} ${v}`)
    }
    assert.ok(d.sectors.some(s => s.correlation['DX-Y.NYB'] !== null))
  })
})

test('sparklines end on the latest session', async () => {
  await withFetch(ok, async () => {
    const d = await fresh().getFxData()
    for (const sec of d.sectors) {
      const snaps = d.snapshots[sec.id]
      assert.ok(snaps.length > 10)
      assert.equal(snaps[snaps.length - 1].synced_at, new Date(END * 1000).toISOString())
    }
  })
})

test('a failing pair is skipped, the rest still render, and nothing is invented for it', async () => {
  await withFetch(async url => (url.includes('USDCAD') ? new Response('no', { status: 403 }) : ok(url)), async () => {
    const d = await fresh().getFxData()
    assert.equal(d.holdings.filter(h => h.ticker === 'USDCAD').length, 0)
    assert.equal(d.holdings.length, 16)
    const cad = d.sectors.find(s => s.name.startsWith('CAD'))
    assert.equal(cad.month_pct, null); assert.equal(cad.stock_count, 0)
    const usd = d.sectors.find(s => s.name.startsWith('USD'))
    assert.ok(usd.month_pct !== null)
    assert.ok(d.sectors.filter(s => s.month_pct !== null).every(s => s.quarter_rank <= 5))
  })
})

test('the second host is tried when the first fails', async () => {
  const seen = []
  await withFetch(async url => { seen.push(new URL(url).hostname); return url.includes('query1') ? new Response('', { status: 500 }) : ok(url) }, async () => {
    const d = await fresh().getFxData()
    assert.equal(d.holdings.length, 18)
    assert.ok(seen.includes('query1.finance.yahoo.com') && seen.includes('query2.finance.yahoo.com'))
  })
})

test('total feed failure returns empty rows quickly and is not memoised', async () => {
  const mod = fresh()
  await withFetch(async () => { throw new Error('offline') }, async () => {
    const d = await mod.getFxData()
    assert.equal(d.holdings.length, 0); assert.equal(d.benchmarks.length, 0)
  })
  await withFetch(ok, async () => {
    const d = await mod.getFxData()
    assert.equal(d.holdings.length, 18)
  })
})

test('last good series is served when a refresh fails (stale beats empty)', async () => {
  const mod = fresh()
  const realNow = Date.now
  try {
    await withFetch(ok, async () => { assert.equal((await mod.fetchPairSeries('EURUSD')).close.length, N) })
    Date.now = () => realNow() + 10 * 60_000
    await withFetch(async () => new Response('', { status: 503 }), async () => {
      const s = await mod.fetchPairSeries('EURUSD')
      assert.equal(s.close.length, N)
    })
  } finally { Date.now = realNow }
})
