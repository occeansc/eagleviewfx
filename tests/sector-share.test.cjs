// Deterministic offline fixtures for the currency share snapshot data layer.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const { load } = require('./load.cjs')
const types = load('lib/types.ts')
const history = load('lib/history.ts')
const snap = load('lib/shareSnapshot.ts', { './history': history, './types': types })
const { buildSectorSnapshotData, SECTOR_PERIODS, renderSectorSnapshot } = load('lib/sectorSnapshot.ts', { './shareSnapshot': snap, './types': types })

const sector = {
  id: 1, name: 'Japanese Yen', stock_count: 6,
  day_pct: 0.42, week_pct: 1.1, month_pct: 2.6, quarter_pct: 4.62, half_year_pct: null, ytd_pct: -3.3, year_pct: -8.5, five_year_pct: -31.4,
  day_rank: 3, week_rank: 2, month_rank: 2, quarter_rank: 2, half_year_rank: 1, ytd_rank: 6, year_rank: 6, five_year_rank: 6,
  quarter_rank_change: 2, prev_quarter_pct: 4.12,
  correlation: { 'DX-Y.NYB': -0.62, 'GC=F': 0.18, '^GSPC': -0.4 },
}
const hold = (ticker, q) => ({ ticker, quarter_pct: q })
const holdings = [hold('USDJPY', -1.2), hold('GBPJPY', 2.4), hold('EURJPY', 1.9), hold('AUDJPY', 0.6), hold('CADJPY', Infinity), hold('NA', null)]

test('currency snapshot data: values, rank, momentum and correlation come from stored rows', () => {
  const d = buildSectorSnapshotData(sector, holdings, [], '3M')
  assert.equal(d.value, 4.62)
  assert.equal(d.rank, 2)
  assert.equal(d.rankChange, 2)
  assert.ok(Math.abs(d.momentum - 0.5) < 1e-9)
  assert.deepEqual(d.correlation, [{ label: 'DXY', value: -0.62 }, { label: 'Gold', value: 0.18 }, { label: 'S&P 500', value: -0.4 }])
  assert.equal(d.periodName, '3 Months')
  assert.deepEqual(d.returns.map(r => r.label), SECTOR_PERIODS)
  assert.equal(d.returns.filter(r => r.selected).length, 1)
  assert.equal(d.returns.find(r => r.label === '6M').value, null)
  assert.equal(d.returns.find(r => r.label === '5Y').value, -31.4)
  for (const key of ['breadth', 'alpha', 'up', 'down']) assert.equal(Object.hasOwn(d, key), false)
})

test('strongest/weakest pairs ignore non-finite and missing values and never overlap', () => {
  const d = buildSectorSnapshotData(sector, holdings, [], '3M')
  assert.deepEqual(d.leaders.map(h => h.ticker), ['GBPJPY', 'EURJPY', 'AUDJPY'])
  assert.deepEqual(d.laggards.map(h => h.ticker), ['USDJPY'])
  const none = buildSectorSnapshotData(sector, [hold('A', -1), hold('B', -2)], [], '3M')
  assert.deepEqual(none.leaders, [])
  assert.deepEqual(none.laggards.map(h => h.ticker), ['B', 'A'])
})

test('missing or out-of-range correlation stays unavailable', () => {
  const none = buildSectorSnapshotData({ ...sector, correlation: undefined }, holdings, [], '3M')
  assert.ok(none.correlation.every(c => c.value === null))
  const bad = buildSectorSnapshotData({ ...sector, correlation: { 'DX-Y.NYB': 1.4, 'GC=F': NaN, '^GSPC': 0 } }, holdings, [], '3M')
  assert.deepEqual(bad.correlation.map(c => c.value), [null, null, 0])
})

test('renderer keeps the simplified branding and understated footer', () => {
  const source = fs.readFileSync(path.join(root, 'lib/sectorSnapshot.ts'), 'utf8')
  assert.doesNotMatch(source, /tracked\(ctx, 'EAGLEVIEW'|siteLabel|S&P 500 alpha|BREADTH/)
  assert.match(source, /Delayed data · Not financial advice/)
})

test('all eight periods match stored fields, rank direction and previous-session momentum', () => {
  const prefixes = ['day', 'week', 'month', 'quarter', 'half_year', 'ytd', 'year', 'five_year']
  for (const [i, period] of SECTOR_PERIODS.entries()) {
    const key = prefixes[i]
    const row = { ...sector, [`${key}_pct`]: 20 + i, [`prev_${key}_pct`]: 19 + i, [`${key}_rank`]: i + 1, [`${key}_rank_change`]: -3 }
    const d = buildSectorSnapshotData(row, [], [], period)
    assert.equal(d.value, 20 + i); assert.equal(d.rank, i + 1)
    assert.equal(d.rankChange, -3); assert.equal(d.momentum, 1)
    assert.equal(d.returns.find(r => r.selected).label, period)
  }
})

test('duplicates, zero and non-finite operands are not invented movers', () => {
  const d = buildSectorSnapshotData(sector, [hold('A', 1), hold('A', 1), hold('Z', 0), hold('B', -1)], [], '3M')
  assert.deepEqual(d.leaders, [{ ticker: 'A', value: 1 }])
  assert.deepEqual(d.laggards, [{ ticker: 'B', value: -1 }])
  for (const bad of [undefined, null, NaN, Infinity, -Infinity]) {
    const data = buildSectorSnapshotData({ ...sector, quarter_pct: bad }, holdings, [], '3M')
    assert.equal(data.value, null); assert.equal(data.momentum, null)
  }
})

test('actual renderer shows New York time or explicit unavailable, rank, correlation and a clean footer', async () => {
  const text = []
  const ctx = new Proxy({}, { get: (_, k) => {
    if (k === 'measureText') return s => ({ width: s.length * 10 })
    if (k === 'fillText') return s => text.push(s)
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} })
    return () => {}
  }, set: () => true })
  global.Path2D = class {}
  global.document = { createElement: () => ({ getContext: () => ctx, toBlob: cb => cb(new Blob(['fixture'])) }) }
  const data = buildSectorSnapshotData(sector, holdings, [], '3M')
  try {
    await renderSectorSnapshot({ ...data, name: 'Fixture', assetCount: 6, theme: 'dark', asOf: null })
    assert.ok(text.includes('Data timestamp unavailable'))
    assert.ok(text.includes('Delayed data · Not financial advice'))
    assert.ok(text.includes('#2'))
    assert.ok(!text.some(s => /Synced|EAGLEVIEW|Yahoo|Stored dashboard|https?:|BREADTH|ALPHA|S&P 500 alpha/i.test(s) && s !== 'S&P 500'))
    text.length = 0
    const stamp = new Date('2026-07-22T14:35:00Z')
    await renderSectorSnapshot({ ...data, name: 'Fixture', assetCount: 6, theme: 'light', asOf: stamp })
    assert.ok(text.includes('Jul 22, 2026 at 10:35 AM EDT'))
    for (const period of ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y']) {
      text.length = 0
      const selected = buildSectorSnapshotData(sector, holdings, [], period)
      await renderSectorSnapshot({ ...selected, name: 'Fixture', theme: 'light', asOf: stamp })
      assert.ok(text.includes(`${selected.periodName} strength`))
    }
  } finally { delete global.document; delete global.Path2D }
})
