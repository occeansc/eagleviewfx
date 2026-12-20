// High-impact calendar: keeps only high-impact events for the six tracked currencies.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const C = load('lib/calendar.ts')

const raw = [
  { title: 'Non-Farm Employment Change', country: 'USD', date: '2026-12-04T08:30:00-05:00', impact: 'High', forecast: '150K', previous: '12K' },
  { title: 'Bank Holiday', country: 'GBP', date: '2026-12-25T00:00:00-05:00', impact: 'Holiday', forecast: '', previous: '' },
  { title: 'Minor Data', country: 'EUR', date: '2026-12-04T05:00:00-05:00', impact: 'Medium', forecast: '', previous: '' },
  { title: 'CNY Thing', country: 'CNY', date: '2026-12-04T01:00:00-05:00', impact: 'High', forecast: '', previous: '' },
  { title: 'BoJ Policy Rate', country: 'jpy', date: '2026-12-03T22:00:00-05:00', impact: 'High', forecast: ' ', previous: '0.50%' },
  { title: 'Non-Farm Employment Change', country: 'USD', date: '2026-12-04T08:30:00-05:00', impact: 'High', forecast: '150K', previous: '12K' },
  { title: 'Broken date', country: 'USD', date: 'soon', impact: 'High' },
  null, 7, { title: 'No date', country: 'USD', impact: 'High' },
]

test('parseCalendar keeps high impact for tracked currencies, sorted, de-duplicated, blanks as null', () => {
  const out = C.parseCalendar(raw)
  assert.deepEqual(out.map(e => `${e.currency} ${e.title}`), ['JPY BoJ Policy Rate', 'USD Non-Farm Employment Change'])
  assert.equal(out[0].forecast, null); assert.equal(out[0].previous, '0.50%')
  assert.equal(new Date(out[1].ts).toISOString(), '2026-12-04T13:30:00.000Z')
})

test('parseCalendar tolerates junk input', () => {
  for (const bad of [null, undefined, {}, 'x', 5, []]) assert.deepEqual(C.parseCalendar(bad), [])
})

test('getCalendar returns events, or null when the feed cannot be read', async () => {
  const real = global.fetch
  try {
    global.fetch = async () => ({ ok: true, json: async () => raw })
    assert.equal((await C.getCalendar()).length, 2)
    global.fetch = async () => ({ ok: false, json: async () => ({}) })
    assert.equal(await C.getCalendar(), null)
    global.fetch = async () => { throw new Error('network') }
    assert.equal(await C.getCalendar(), null)
    global.fetch = async () => ({ ok: true, json: async () => { throw new Error('bad json') } })
    assert.equal(await C.getCalendar(), null)
  } finally { global.fetch = real }
})

test('dayKey follows the New York calendar day across midnight and daylight saving', () => {
  assert.equal(C.dayKey(Date.parse('2026-12-05T04:59:00Z'), 'America/New_York'), '2026-12-04')
  assert.equal(C.dayKey(Date.parse('2026-12-05T05:00:00Z'), 'America/New_York'), '2026-12-05')
  assert.equal(C.dayKey(Date.parse('2026-07-05T03:59:00Z'), 'America/New_York'), '2026-07-04')
})
