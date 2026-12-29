# kkval.com — seo

## Current Truth & Invariants
- Backfilled from historical conversations; verify live code/metrics before assuming invariants are still current.

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-07 | Healthy crawl. Too early for organic human query signal; 45,033 URLs in sitemap. | Backfilled | — | [portfolio-gsc-sitemap-crawl-audit](studies/2026-12-07-portfolio-gsc-sitemap-crawl-audit.md) |
| 2026-12-19 | kkval.com resubmitted in GSC with 43,129 URLs, 0 errors. No change in URL count — already healthy. | Backfilled | c3c3a9b, 7978e86f, 51a81cb, e4d1999 | [portfolio-indexing-crawler-audit-48h](studies/2026-12-19-portfolio-indexing-crawler-audit-48h.md) |

## Failed / Reverted / Do-Not-Repeat
- **thecarpicker.com had a bogus robots.txt entry submitted as a sitemap in GSC since Oct 2023, causing only 822 URLs to be discovered.** — A robots.txt file was mistakenly submitted as a sitemap entry in GSC, which likely suppressed proper sitemap discovery for years.
- **lolskin.info had 3,696 Googlebot-Image 404 hits on /lol-game-data/assets/ paths.** — Embedded CommunityDragon JSON strings in page content reference raw asset URLs that don't exist on the site; proxying them would burn crawl budget.
- **Submitting carpicker and polymonk sitemaps via the GSC API** — Service account has siteRestrictedUser (read-only) scope → HTTP 403
- **Relying on a homepage-only redirect for the kkstake.com → insiderarchive.com migration** — Google kept kkstake.com canonical and routed all queries there; insiderarchive.com got 0 queries

## Open Questions & Revisit Triggers
- None recorded yet.
