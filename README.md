# EagleViewFX

Same family as EagleView, built for currencies. Everything applicable and
replicable carried across, plus what is unique to FX. Version 2.0.0.

## From EagleView

- Breadth summary: pairs, timeframe, up and down count, timestamp, breadth bar
- One-word sentiment from pulse breadth, S&P 500, dollar and gold
- Timeframe selector: 1 Day, 1 Week, 1 Month, 3 Months, 1 Year, in the link
  as `?period=1W`, driving every view
- Market Pulse: S&P 500, Nasdaq, Bitcoin, Dollar Index, WTI crude, gold
- Rankings with diverging bars and Gold, Silver, Bronze tiers: currency
  strength in place of sector rankings, plus pair rankings
- Heatmap view: ranked tiles with breadth, colour scale, tap any tile for
  detail, for currencies and for pairs
- Screener view: every instrument, positive and negative count, sortable
  Price, period, 1D, 1W and Range columns, search and filters
- Watchlist view: stars persisted on device, favourites first in pair list
- Detail sheet: chart with dates, high, low, previous close or period open,
  period range position, multi-timeframe change, previous and next, swipe
  and arrow keys, deep link as `?pair=EURUSD`
- Dark and light mode, share, install prompt with iOS splash screens,
  offline grace with last saved prices per timeframe, pull to refresh,
  service worker that never substitutes index.html for assets, cookieless
  Vercel Analytics, iPhone safe-area top clearance, three-decimal version

## Unique to FX

- Nine currency pairs with flag circles, search and sorting including
  volatility
- Equal-weighted currency strength across AUD, EUR, GBP, JPY, USD, CAD
- Cross-rate matrix for every currency combination, tap through to detail
  or converter
- Trading sessions in Lagos time with countdowns, London and New York
  overlap called out, weekend state honest
- Currency converter from live cross rates
- Pip value per standard lot and correlation against the Dollar Index in
  the detail sheet
- Price alerts stored on device, checked on every refresh, with optional
  notification

## Setup

Static page plus one Vercel serverless function, no build step, no database,
no API key. `api/quotes.js` reads the Yahoo Finance chart API for all fifteen
symbols in parallel, edge-cached per timeframe (60 seconds for 1 Day, longer
for wider ranges), so visitor count never multiplies upstream requests.
Screener 1D and 1W columns ride the same call, reusing the period fetch
where it overlaps. Detail multi-timeframe is one symbol across five periods,
cached five minutes. The page refreshes every 60 seconds while visible.

## Deploy

Push to `main` in one batched commit. Vercel deploys production from `main`
only. Every push bumps the three-decimal version in the footer and the
service worker cache name together. Enable Web Analytics on the Vercel
project once, the script tag is already in the page.

Market data delayed. Not financial advice.
