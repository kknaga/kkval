---
date: 2026-12-10
site: kkval
subject: ux-product
status: current
superseded_by: null
bottom_line: "Both kkstake (insiderarchive.com) and kkval were sitting on large, under-leveraged datasets behind cluttered 'SEO encyclopedia' homepages. Pivoting each to a single primary workflow (a live signal/risk feed above the fold) plus a 3-link nav, browser watchlist, and single-hop 308 SEO closure for all consolidated/retired routes shipped cleanly: kkstake 128/128 tests, kkval 37/37 tests, both deployed and Cloudflare-purged with live HTTP verification."
tags: [pivot, signal-feed, risk-feed, seo-closure, 308-redirect, noindex, cloudflare-purge, watchlist]
commits: [83b7855, 1b4e508, 38ece57, aaabe38, 357d796]
conversation_id: 24a68486-2a31-46e6-aaea-8660b550db58
portfolio_ref: null
---
# kkstake/kkval pivot to signal feeds with SEO closure

**Bottom Line:** Both kkstake (insiderarchive.com) and kkval were sitting on large, under-leveraged datasets behind cluttered 'SEO encyclopedia' homepages. Pivoting each to a single primary workflow (a live signal/risk feed above the fold) plus a 3-link nav, browser watchlist, and single-hop 308 SEO closure for all consolidated/retired routes shipped cleanly: kkstake 128/128 tests, kkval 37/37 tests, both deployed and Cloudflare-purged with live HTTP verification.

# kkstake & kkval: Signal-Feed Pivot + SEO Closure

## Bottom line
Both sites had large, under-leveraged datasets hidden behind cluttered 'SEO encyclopedia' homepages. Pivoting each to a single primary workflow (live feed above the fold), a 3-link nav, browser watchlist, and single-hop 308 SEO closure shipped cleanly and verified live.

## Dataset leverage (the unfair advantage)
### kkstake (insiderarchive.com)
| Asset | Scale |
|---|---|
| daily_prices + stock_splits | 14.4M price rows (2003-2026, 8,231 tickers) + 3,038 splits |
| insider_trades / insider_stakes | 3.5M trades (1.53M open-market), 292K stakes, 155K insiders, 10.8K companies |
| politician_trades | 219K trades across 508 officials |
| Precomputed returns | 312,948 insider + 68,212 politician trades |

### kkval
| Asset | Scale |
|---|---|
| recent_filings | 353,844 (21,231 is_dilution_filing) |
| financial_periods | 130,443 (XBRL provenance_json) |
| company_health_snapshots | 7,123 (2,606 healthy / 1,544 watch / 1,599 high risk / 1,025 critical / 349 excluded) |
| companies | 8,011 |
| insider_transactions / institutional_holdings | 672 / 0 (dead weight, removed) |

## Changes
- **kkstake**: homepage -> live SEC Form 4 / STOCK Act Signal Feed (7 presets), price-and-trade charts, watchlist, 3-link nav.
- **kkval**: homepage -> Pre-Trade Risk & Dilution Feed (6 presets), entity/verdict filters, watchlist, cross-link to insiderarchive.com.
- **SEO closure (both)**: single-hop 308 for consolidated routes preserving legacy query params; retired tools as HTTP 200 noindex,follow with zero hreflang; sitemaps pruned to canonical routes.

## Live risk-feed preset totals (kkval)
dilution_filings 18,836 | critical_runway 1,208 | heavy_dilution 1,328 | biotech_runway 792 | net_cash 883 | buybacks 1,091

## Verification
- kkstake: 128/128 tests (22 suites), typecheck/lint/build clean. Commits 83b7855, 1b4e508, 38ece57, 357d796.
- kkval: 37/37 tests (10 suites), typecheck/lint/build clean. Commit aaabe38.
- Deployed on NUCs (kkstake 192.168.0.85, kkval 192.168.0.162); Cloudflare purge_everything on both domains; live HTTPS 200/308 checks passed.

## Negative knowledge / pitfalls
- **Congress preset returned 0 rows** filtering asset_category on 'stock'/'etf' -> fixed to stock_etf/option (1b4e508). Verify preset filters against live PG row counts.
- **New site invisible after deploy** -> Cloudflare cache not purged; always purge_everything.
- **Localized trailing-slash routes double-hopped** (/es/senate) -> fixed to single 308 hop; test all 7 locales.
- **No market-cap column** in kkval companies/health tables -> filter by entityClass/verdict instead of market-cap buckets.

## Timeless invariants
- Present a strong dataset as a single primary workflow above the fold, not a directory.
- Consolidated/retired routes: single-hop 308, preserve legacy params, retired tools = 200 noindex,follow (not 404), prune sitemaps.
- Purge Cloudflare after every deploy.

## Timeless Invariants
- A cluttered multi-section homepage that presents a strong dataset 'like an SEO encyclopedia' underperforms a single primary workflow placed above the fold.
- Consolidated/retired routes must resolve in a single 308 hop (no trailing-slash double hop) and preserve legacy query params mapped to the new schema.
- Retired standalone tools should return HTTP 200 with noindex,follow and zero hreflang links, not a 404 error badge.
- Sitemaps must be pruned of consolidated/retired routes so only canonical active URLs are advertised.
- After deploying behind Cloudflare, purge_everything is required or the new site is not visible.

## Failed / Reverted / Do-Not-Repeat
- **Politician 'congress' preset returned 0 rows against asset_category 'stock'/'etf'.** — Live endpoint testing showed the filter used wrong asset_category values. *(Revisit: Fixed in 1b4e508 by filtering on stock_etf/option; verify any new preset filters against live PG row counts before shipping.)*
- **New site not visible after deploy.** — Cloudflare edge cache not purged. *(Revisit: Always purge_everything on both domains after deploy.)*
- **Non-English trailing-slash routes double-hopped (e.g. /es/senate -> /es/?... -> /es?...).** — Redirect logic produced two hops for localized paths. *(Revisit: Fixed to single 308 hop; test all 7 locales for hop count.)*
- **RiskFeedParams could not filter by market-cap buckets.** — companies and company_health_snapshots do not store market cap. *(Revisit: Filter by indexed entityClass and verdict columns instead.)*
