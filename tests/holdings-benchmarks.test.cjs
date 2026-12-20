const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { load } = require('./load.cjs')
const types = load('lib/types.ts')
const { finiteReturn } = load('lib/holdingsComparison.ts')
test('only finite returns are shown', () => {
  for (const bad of [null, NaN, Infinity, -Infinity]) assert.equal(finiteReturn(bad), null)
  assert.equal(finiteReturn(0), 0)
  assert.equal(finiteReturn(-1.5), -1.5)
})

test('signed percentages use a true minus, and a value that rounds to zero carries no sign', () => {
  const { formatSigned } = types
  assert.equal(formatSigned(1.436, 2, '%'), '+1.44%')
  assert.equal(formatSigned(-0.02, 2, '%'), '−0.02%')
  assert.equal(formatSigned(-0.04, 1, '%'), '0.0%')
  assert.equal(formatSigned(0, 1, 'pp'), '0.0pp')
  assert.equal(formatSigned(-123456.78, 1, '%'), '−123456.8%')
  for (const digits of [0, 1, 2]) {
    const zero = digits ? `0.${'0'.repeat(digits)}` : '0'
    for (const value of [0, -0, Number.MIN_VALUE, -Number.MIN_VALUE]) assert.equal(formatSigned(value, digits), zero)
    for (const value of [null, undefined, NaN, Infinity, -Infinity]) assert.equal(formatSigned(value, digits), '—')
    for (const value of [Number.MAX_VALUE, -Number.MAX_VALUE]) {
      const text = formatSigned(value, digits)
      assert.ok(text.startsWith(value < 0 ? '−' : '+'))
      assert.doesNotMatch(text, /Infinity|NaN|e\+/)
    }
  }
  assert.equal(formatSigned(-0.004, 2, '%'), '0.00%')
  assert.equal(formatSigned(0.004, 2, '%'), '0.00%')
  assert.equal(formatSigned(-0.005, 2, '%'), '−0.01%')
  assert.equal(formatSigned(0.005, 2, '%'), '+0.01%')
  assert.equal(formatSigned(-0.05, 1, '%'), '−0.1%')
  assert.equal(formatSigned(0.05, 1, '%'), '+0.1%')
  assert.equal(formatSigned(-0.15, 1), '−0.2')
  assert.equal(formatSigned(1.005, 2), '+1.01')
  assert.equal(formatSigned(-1.005, 2), '−1.01')
  assert.equal(formatSigned(-0.5, 0), '−1')
  assert.equal(formatSigned(-0.02), '−0.02')
})

test('popup raw momentum preserves symmetric threshold boundaries without changing default consumers', () => {
  for (const value of [-0.051, -0.05, -0.049, 0, 0.049, 0.05, 0.051]) {
    const sector = {quarter_pct:value, prev_quarter_pct:0}
    assert.equal(types.getMomentumDelta(sector, '3M', false), value)
    assert.equal(types.getMomentumDelta(sector, '3M'), Math.round(value * 10) / 10)
  }
  for (const value of [null, NaN, Infinity, -Infinity]) assert.equal(types.getMomentumDelta({quarter_pct:value,prev_quarter_pct:0}, '3M', false), null)
  assert.equal(types.getMomentumDelta({quarter_pct:Number.MAX_VALUE,prev_quarter_pct:-Number.MAX_VALUE}, '3M', false), null)
})

test('a near-zero momentum reads "Mom Flat" and the popup carries no breadth or alpha language', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'components/HoldingsModal.tsx'), 'utf8')
  assert.match(src, /'Mom Flat'/)
  assert.doesNotMatch(src, /breadth|alpha|vs Market|Assessed Assets|>Company</i)
})
