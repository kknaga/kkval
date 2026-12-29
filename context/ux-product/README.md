# kkval.com — ux-product

## Current Truth & Invariants
- Backfilled from historical conversations; verify live code/metrics before assuming invariants are still current.

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-10 | Both kkstake (insiderarchive.com) and kkval were sitting on large, under-leveraged datasets behind cluttered 'SEO encyclopedia' homepages. P | Backfilled | 83b7855, 1b4e508, 38ece57, aaabe38 | [kkstake-kkval-signal-feed-pivot-and-seo-closure](studies/2026-12-10-kkstake-kkval-signal-feed-pivot-and-seo-closure.md) |
| 2026-12-28 | Deliberately modest change (commit 6ade9bd) - low-value site, so only the left-rail shell was ported, not the full facet rework. | Backfilled | e55bcf6d, 45c68aa, f8bcc80, 6ade9bd | [finder-left-rail-screener-architecture-rollout](studies/2026-12-28-finder-left-rail-screener-architecture-rollout.md) |

## Failed / Reverted / Do-Not-Repeat
- **kkmet-lol's first production build leaked http://localhost:3005 into the deployed chunks because a local .env.local override set NEXT_PUBLIC_LOLSKIN_ORIGIN.** — NEXT_PUBLIC_* env vars are inlined at build time, so a stale local override silently ships dev origins to production.
- **/usr/local/bin/cloudflare-purge-cache is not installed on this Mac, so no zone purge ran after the Worker deploy.** — Relied on versioned asset URLs instead of a cache purge.
- **No browser verification was run after the four-site rollout - only typecheck, lint, tests, production builds, and HTTP 200 checks.** — HTTP 200 does not prove layout correctness; the left rail, drawer, and RTL behavior are unverified visually.
- **Do not assume a monorepo: polymonk, kkstake, kkval are separate Tailwind v4 repos, so 'shared primitives' had to be hand-replicated per repo.** — Divergence risk - the three copies will drift unless re-synced.
- **Politician 'congress' preset returned 0 rows against asset_category 'stock'/'etf'.** — Live endpoint testing showed the filter used wrong asset_category values.
- **New site not visible after deploy.** — Cloudflare edge cache not purged.
- **Non-English trailing-slash routes double-hopped (e.g. /es/senate -> /es/?... -> /es?...).** — Redirect logic produced two hops for localized paths.
- **RiskFeedParams could not filter by market-cap buckets.** — companies and company_health_snapshots do not store market cap.

## Open Questions & Revisit Triggers
- None recorded yet.
