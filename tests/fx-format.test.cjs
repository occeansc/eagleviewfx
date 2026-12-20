const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const T = load('lib/types.ts')

test('pair quotes keep exchange decimals: 3 for JPY-quoted pairs, 5 otherwise', () => {
  assert.equal(T.formatPrice(150.1234567, 'USDJPY'), '150.123')
  assert.equal(T.formatPrice(191.4, 'GBPJPY'), '191.400')
  assert.equal(T.formatPrice(1.0852, 'EURUSD'), '1.08520')
  assert.equal(T.formatPrice(0.854321, 'EURGBP'), '0.85432')
})

test('market pulse levels use grouped two decimals; no symbol falls back to magnitude', () => {
  assert.equal(T.formatPrice(6123.456, '^GSPC'), '6,123.46')
  assert.equal(T.formatPrice(103.456, 'DX-Y.NYB'), '103.46')
  assert.equal(T.formatPrice(71.2, 'CL=F'), '71.20')
  assert.equal(T.formatPrice(2641.5, 'GC=F'), '2,641.50')
  assert.equal(T.formatPrice(1.2, undefined), '1.20000')
  assert.equal(T.formatPrice(null, 'EURUSD'), '—')
  assert.equal(T.formatPrice(NaN), '—')
})

test('returns use a true minus and no sign on zero', () => {
  assert.equal(T.formatPct(0.456), '+0.46%')
  assert.equal(T.formatPct(-0.456), '−0.46%')
  assert.equal(T.formatPct(0), '0.00%')
  assert.equal(T.formatPct(-0.001), '0.00%')
  assert.equal(T.formatPct(12.34), '+12.3%')
  assert.equal(T.formatPct(null), '—')
  assert.equal(T.formatPct(Infinity), '—')
})

test('pips are derived from the % move and the quote the move ended at', () => {
  // EURUSD 1.0800 → 1.0852 is +0.4815% and 52 pips.
  const pct = (1.0852 / 1.0800 - 1) * 100
  assert.ok(Math.abs(T.pipsFromPct(1.0852, pct, 0.0001) - 52) < 1e-6)
  // USDJPY 150.00 → 149.50 is −0.3333% and −50 pips of 0.01.
  const jp = (149.5 / 150 - 1) * 100
  assert.ok(Math.abs(T.pipsFromPct(149.5, jp, 0.01) + 50) < 1e-6)
  assert.equal(T.pipsFromPct(null, 1, 0.01), null)
  assert.equal(T.pipsFromPct(1.1, null, 0.0001), null)
  assert.equal(T.pipsFromPct(1.1, 1, 0), null)
})

test('pip labels', () => {
  assert.equal(T.formatPips(52.04), '+52.0 pips')
  assert.equal(T.formatPips(-52.04), '−52.0 pips')
  assert.equal(T.formatPips(124.6), '+125 pips')
  assert.equal(T.formatPips(85.3, false), '85.3 pips')
  assert.equal(T.formatPips(0.01), '0.0 pips')
  assert.equal(T.formatPips(null), '—')
})

test('heat is judged against the timeframe, so a 1D tile and a 1Y tile use the same palette', () => {
  assert.equal(T.heatNorm(null, '1D'), null)
  assert.ok(Math.abs(T.heatNorm(0.12, '1D') - 1) < 1e-9)
  assert.ok(Math.abs(T.heatNorm(2, '1Y') - 1) < 1e-9)
  for (const p of Object.keys(T.HEAT_SCALE)) assert.ok(T.HEAT_SCALE[p] > 0)
})

const cur = (code, m, q) => ({ name: `${code} · x`, month_pct: m, quarter_pct: q })
test('regime: commodity currencies vs the yen over 1M and 3M, both must agree', () => {
  assert.equal(T.computeRegime([]), 'loading')
  assert.equal(T.computeRegime([cur('AUD', 2, 3), cur('CAD', 1, 3), cur('JPY', -1, -1)]), 'risk-on')
  assert.equal(T.computeRegime([cur('AUD', -2, -3), cur('CAD', -1, -3), cur('JPY', 1, 1)]), 'risk-off')
  assert.equal(T.computeRegime([cur('AUD', 2, -3), cur('CAD', 1, -3), cur('JPY', -1, 1)]), 'mixed')
  assert.equal(T.computeRegime([cur('AUD', 0.1, 0.1), cur('CAD', 0, 0), cur('JPY', 0, 0)]), 'mixed')
  assert.equal(T.computeRegime([cur('EUR', 1, 1)]), 'mixed')
  assert.equal(T.computeRegime([cur('AUD', null, 1), cur('CAD', null, 1), cur('JPY', 0, 0)]), 'mixed')
})

test('strongest / weakest crosses read the stored pick, or nothing', () => {
  const pick = { vs: 'JPY', pair: 'AUDJPY', pct: 1.2 }
  assert.deepEqual(T.getCrosses({ crosses: { '1D': { best: pick, worst: null } } }, '1D'), { best: pick, worst: null })
  assert.deepEqual(T.getCrosses({}, '1D'), { best: null, worst: null })
})

test('no equity vocabulary survives in the shared type/scoring layer', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'lib/types.ts'), 'utf8')
  for (const word of ['getBreadth', 'computeScorecard', 'ScorecardLevel', 'TickerEarnings', 'EarningsTime']) assert.ok(!src.includes(word), word)
})
