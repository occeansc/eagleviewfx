# EagleViewFX

Market pulse (S&P 500, Nasdaq, Bitcoin, Dollar Index, WTI crude, gold) and
nine currency pairs, at a glance. Installable PWA, version 1.0.0.

## Setup

Static page plus one Vercel serverless function, no build step, no database,
no API key. `api/quotes.js` reads the Yahoo Finance chart API for all fifteen
symbols in parallel and is edge-cached for 60 seconds, so visitor count never
multiplies upstream requests. The page refreshes every 60 seconds while
visible, keeps the last saved prices offline, and handles network failure
gracefully.

## Deploy

Push to `main` in one batched commit. Vercel deploys production from `main`
only. Every push bumps the three-decimal version in the footer and the
service worker cache name together.

Market data delayed. Not financial advice.
