---
date: 2026-12-07
site: kkval
subject: architecture
status: current
superseded_by: null
bottom_line: "kkval had no valuation model despite Search Console traffic for 'stock valuation calculator'; shipped a 2-stage FCF DCF calculator at /calculator with live health indicators, resolved a node:fs browser-bundle build failure, and deployed to 192.168.0.162 (pm2, port 3002)."
tags: [kkval, dcf, calculator, nextjs, bundle, seo, i18n, deploy]
commits: [26a1c02]
conversation_id: b2942e31-0201-4b30-92c1-79beebdd4348
portfolio_ref: null
---
# kkval Interactive DCF Calculator: Build, Bundle Pitfall, Deploy

**Bottom Line:** kkval had no valuation model despite Search Console traffic for 'stock valuation calculator'; shipped a 2-stage FCF DCF calculator at /calculator with live health indicators, resolved a node:fs browser-bundle build failure, and deployed to 192.168.0.162 (pm2, port 3002).

# kkval Interactive DCF Calculator: Build, Bundle Pitfall, Deploy

## Context
Search Console showed users landing on kkval searching for "stock valuation calculator" / "how to value a company", but the site only had per-stock reports. The user requested an interactive calculator at `/calculator` using kkval's own valuation model from `/methodology`.

## Key Finding: No Valuation Model Existed
kkval's `/methodology` and `compute.ts` implemented **only a financial health model**:
1. Cash Runway & Total Liquidity
2. Free Cash Flow & Standalone Quarters
3. Share Dilution, Stock Splits & Offering Alerts
4. Insider Conviction & Sector Rules

There was **no DCF, discount rate, growth projection, or intrinsic value formula** anywhere in the repo. `schema.ts` stores SEC EDGAR fundamentals, Form 4, and Form 13F only — no live share price or market cap.

## What Was Built (commit 26a1c02)

### DCF Engine (`src/lib/valuation/dcf.ts`)
- 2-stage FCF DCF: 5- or 10-year revenue/FCF projection, Gordon Growth terminal value, EV → equity bridge, intrinsic value per share, optional upside/margin of safety vs. manual share price, 3×3 sensitivity table.
- `buildCalculatorPresetFromProfile` converts any company's SEC filings into default DCF inputs in native reporting currency.

### Shared Health Evaluation (`src/lib/health/evaluate.ts`)
- Extracted `evaluateHealthMetrics` so both `computeHealthSnapshot` and `/calculator` apply identical cash runway, dilution, debt-to-liquidity, warning, and verdict rules.

### UI & API
- `/calculator` page with `?ticker=SYM` SSR prefill, ticker autocomplete, manual mode, live sliders, health indicator cards.
- `/api/calculator/[ticker]` returns company defaults and 90-day insider metrics.
- `FAQPage` JSON-LD, accessibility/form patterns.

### SEO & i18n
- Section 5 (`#valuation-model`) added to `/methodology`.
- `/calculator` linked from homepage, per-stock pages, header/drawer/footer nav, `proxy.ts` RESERVED_TOP_SEGMENTS, sitemap chunk 0.
- Localized copy across 7 languages (en, es, ko, pt, ja, zh-tw, de).

## Build Pitfall: node:fs in Browser Bundle
`next build` failed because `ValuationCalculator` (a `"use client"` component) imported `isValidTickerShape` from `ticker-directory.ts`, which pulled `node:fs` from the SEC client into the browser bundle. **Fix**: moved `isValidTickerShape` into a pure client-safe helper `src/lib/sec/ticker-shape.ts`.

## Verification & Deployment
- **Local**: `npm test` (28/28 tests, 8 suites), `typecheck`, `lint` (0 errors, 2 pre-existing warnings in `CustomScreener.tsx`), `build` all passed.
- **Git**: Committed `26a1c02`, pushed to `origin/main`.
- **Server (192.168.0.162)**: Pulled `26a1c02`, `npm run build`, `pm2 restart kkval-web` (online on port 3002).
- **Live checks**: `/calculator` → 200, `/calculator?ticker=AAPL` → 200, `/api/calculator/AAPL` → 200 (verified JSON payload), `/methodology`, `/`, `/stock/AAPL` → 200.

## Negative Knowledge
- **node:fs bundle failure**: Any `"use client"` component importing from server/SEC modules will break `next build`. Keep client-safe helpers in pure modules.
- **cloudflare-purge-cache not installed** on 192.168.0.162 — CDN cache purge step could not run post-deploy.

## Timeless Invariants
- A 'use client' component that transitively imports a module pulling node:fs (e.g. SEC client via ticker-directory.ts) will break next build; pure client-safe helpers must live in their own module.
- Health evaluation logic should be extracted into a shared function so multiple surfaces (per-stock pages, calculator) apply identical rules.

## Failed / Reverted / Do-Not-Repeat
- **next build failed: ValuationCalculator client component pulled node:fs into browser bundle via ticker-directory.ts import.** — A 'use client' component transitively imported a server-only module (SEC client) that requires node:fs. *(Revisit: Any new client component importing from server/SEC modules.)*
- **cloudflare-purge-cache not available on server 192.168.0.162.** — Not installed in server PATH; cache purge step could not run post-deploy. *(Revisit: Next kkval deploy requiring CDN cache invalidation.)*
