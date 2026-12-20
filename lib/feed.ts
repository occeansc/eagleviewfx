/** Fail the render when the market feed is empty so ISR keeps serving the last good page
 *  instead of caching an empty one. Never throws while `next build` runs (the feed may be
 *  unreachable on the build machine); the first runtime request then fills the page. */
export function assertFeed(count: number) {
  if (count > 0) return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  throw new Error('Market data unavailable')
}
