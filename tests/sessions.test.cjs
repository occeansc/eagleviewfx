// Session times are judged on each market's own clock and shown in New York time (EST or EDT).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const S = load('lib/sessions.ts')
const by = name => S.SESSIONS.find(s => s.name === name)
const NY = 'America/New_York'
const clock = (d) => S.formatClock(d, NY)

test('London is 03:00–12:00 New York time in winter and in summer, and 04:00–13:00 in the weeks the US has changed clocks and the UK has not', () => {
  const w = d => S.sessionWindows(by('London'), new Date(d)).find(x => x.start.toISOString().startsWith(d.slice(0, 10)))
  const winter = w('2026-12-15T00:00:00Z'), summer = w('2026-07-15T00:00:00Z')
  assert.equal(clock(winter.start), '03:00'); assert.equal(clock(winter.end), '12:00')
  assert.equal(clock(summer.start), '03:00'); assert.equal(clock(summer.end), '12:00')
  const gap = w('2026-03-18T00:00:00Z')
  assert.equal(clock(gap.start), '04:00'); assert.equal(clock(gap.end), '13:00')
})

test('London switches clocks on 29 Mar 2026: Friday 27th is still GMT, Monday 30th is BST', () => {
  const find = (d, iso) => S.sessionWindows(by('London'), new Date(d)).find(x => x.start.toISOString().startsWith(iso))
  assert.equal(find('2026-03-27T12:00:00Z', '2026-03-27').start.toISOString(), '2026-03-27T08:00:00.000Z')
  assert.equal(find('2026-03-30T12:00:00Z', '2026-03-30').start.toISOString(), '2026-03-30T07:00:00.000Z')
})

test('New York follows US daylight saving, which starts three weeks before the UK', () => {
  const find = (d, iso) => S.sessionWindows(by('New York'), new Date(d)).find(x => x.start.toISOString().startsWith(iso))
  assert.equal(find('2026-03-06T12:00:00Z', '2026-03-06').start.toISOString(), '2026-03-06T13:00:00.000Z')
  assert.equal(find('2026-03-10T12:00:00Z', '2026-03-10').start.toISOString(), '2026-03-10T12:00:00.000Z')
  assert.equal(find('2026-11-02T12:00:00Z', '2026-11-02').start.toISOString(), '2026-11-02T13:00:00.000Z')
})

test('London / New York overlap is 5 h in the gap weeks and 4 h otherwise, in New York time', () => {
  const ov = now => S.nextOverlap(by('London'), by('New York'), new Date(now))
  const gap = ov('2026-03-18T00:00:00Z'), winter = ov('2026-12-15T00:00:00Z')
  assert.equal(`${clock(gap.start)}-${clock(gap.end)}`, '08:00-13:00')
  assert.equal(`${clock(winter.start)}-${clock(winter.end)}`, '08:00-12:00')
})

test('Sydney opens on the previous afternoon in New York and shifts with Australian daylight saving', () => {
  const find = (d, iso) => S.sessionWindows(by('Sydney'), new Date(d)).find(x => x.start.toISOString().startsWith(iso))
  const summer = find('2026-12-15T00:00:00Z', '2026-12-14')   // Tue 15 Dec 08:00 AEDT
  assert.equal(summer.start.toISOString(), '2026-12-14T21:00:00.000Z')
  assert.equal(clock(summer.start), '16:00')
  const winter = find('2026-07-15T00:00:00Z', '2026-07-14')   // Wed 15 Jul 08:00 AEST
  assert.equal(winter.start.toISOString(), '2026-07-14T22:00:00.000Z')
  assert.equal(clock(winter.start), '18:00')
  // AEDT ends 5 Apr 2026: Fri 3rd is still AEDT, Mon 6th is AEST.
  assert.equal(find('2026-04-03T00:00:00Z', '2026-04-02').start.toISOString(), '2026-04-02T21:00:00.000Z')
  assert.equal(find('2026-04-06T00:00:00Z', '2026-04-05').start.toISOString(), '2026-04-05T22:00:00.000Z')
})

test('Tokyo has no daylight saving, so New York sees it shift an hour with US clocks', () => {
  for (const [d, open, close] of [['2026-01-14', '19:00', '04:00'], ['2026-07-14', '20:00', '05:00']]) {
    const w = S.sessionWindows(by('Tokyo'), new Date(`${d}T12:00:00Z`)).find(x => x.start.toISOString().startsWith(d))
    assert.equal(S.formatClock(w.start, 'Asia/Tokyo'), '09:00')
    assert.equal(clock(w.start), open); assert.equal(clock(w.end), close)
  }
})

test('status: open with progress, closed with a countdown to the next open', () => {
  const now = new Date('2026-12-15T10:00:00Z')
  const london = S.sessionStatus(by('London'), now)
  assert.equal(london.open, true)
  assert.ok(Math.abs(london.progress - 2 / 9) < 1e-9)
  assert.equal(S.formatCountdown(london.msToChange), '7h 00m')
  const ny = S.sessionStatus(by('New York'), now)
  assert.equal(ny.open, false); assert.equal(ny.progress, null)
  assert.equal(S.formatCountdown(ny.msToChange), '3h 00m')
  assert.equal(S.sessionStatus(by('Tokyo'), now).open, false)
})

test('weekend: closed Friday after New York closes through Sunday 17:00 New York, Sydney Monday counts as open', () => {
  assert.equal(S.weekendClosed(new Date('2026-12-18T22:30:00Z')), true)   // Fri 17:30 NY
  assert.equal(S.weekendClosed(new Date('2026-12-19T12:00:00Z')), true)   // Saturday
  assert.equal(S.weekendClosed(new Date('2026-12-20T12:00:00Z')), true)   // Sunday morning NY
  assert.equal(S.sessionStatus(by('Sydney'), new Date('2026-12-20T21:30:00Z')).open, true) // Monday 08:30 AEDT
  assert.equal(S.weekendClosed(new Date('2026-12-20T21:30:00Z')), false)
  assert.equal(S.weekendClosed(new Date('2026-12-16T12:00:00Z')), false)
  // A Friday session never reads as a weekend one
  assert.equal(S.sessionStatus(by('New York'), new Date('2026-12-18T20:00:00Z')).open, true)
})

test('countdown, clock and zone labels', () => {
  assert.equal(S.formatCountdown(45 * 60_000), '45m')
  assert.equal(S.formatCountdown(130 * 60_000), '2h 10m')
  assert.equal(S.formatCountdown((3 * 1440 + 4 * 60) * 60_000), '3d 4h')
  assert.equal(S.formatCountdown(-5), '0m')
  assert.equal(S.formatClock(new Date('2026-12-15T23:30:00Z'), NY), '18:30')
  assert.equal(S.zoneLabel(new Date('2026-07-01T00:00:00Z'), NY), 'EDT')
  assert.equal(S.zoneLabel(new Date('2026-12-15T00:00:00Z'), NY), 'EST')
})

test('the Sessions page is fixed to New York and never reads the device zone', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app/sessions/SessionsClient.tsx'), 'utf8')
  assert.match(src, /const TZ = 'America\/New_York'/)
  assert.doesNotMatch(src, /resolvedOptions\(\)\.timeZone/)
})
