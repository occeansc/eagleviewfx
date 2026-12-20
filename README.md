# EagleViewFX

Version 3.0.1. Forex companion to EagleView: same layout family, its own midnight-and-gold look.

**Tabs:** Dashboard, Heatmap, Screener, Sessions, Watchlist.
**Market Pulse:** S&P 500, Nasdaq, BTC, DXY, WTI, Gold.
**Pairs:** AUDJPY, AUDUSD, EURGBP, EURJPY, GBPJPY, GBPUSD, USDJPY, EURUSD, USDCAD.
**Currency strength:** AUD, CAD, EUR, GBP, JPY, USD, each the equal-weighted mean of its signed pair moves (a pair counts positive for its base currency, negative for its quote).

## Stats
Pips, ATR (14D), day range against ATR, 1M range, 20D annualised volatility, distance from the 20/50/200D averages, 52W range position, strongest and weakest cross per currency, 60D correlation of each currency with DXY, Gold and the S&P 500. All of it is computed from Yahoo Finance daily bars; nothing is estimated.

## Sessions
Sydney, Tokyo, London and New York are judged on each market's own clock, so daylight saving is handled per market. Every time is shown in New York time (EST or EDT). The page also lists this week's high-impact news for the six currencies from the public weekly calendar feed (`lib/calendar.ts`), refreshed every 15 minutes.

## Data and cost
Yahoo Finance chart API, read server-side with a five-minute revalidate, no key. The last good data is kept when a request fails. Vercel free plan friendly: pages are cached, one small sentiment request is shared across the app.

## Develop
```
npm install
npm test        # node --test tests/*.test.cjs
npm run build
```
The version lives in `package.json` only; the UI reads it at build time.

`supabase/fx_schema.sql`, `scripts/update_fx.py` and `.github/workflows/sync-fx.yml` are an optional, inactive pipeline; the app does not use them.
