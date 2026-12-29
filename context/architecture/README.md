# kkval.com — architecture

## Current Truth & Invariants
- Backfilled from historical conversations; verify live code/metrics before assuming invariants are still current.

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-07 | kkval had no valuation model despite Search Console traffic for 'stock valuation calculator'; shipped a 2-stage FCF DCF calculator at /calcu | Backfilled | 26a1c02 | [kkval-interactive-dcf-calculator-build](studies/2026-12-07-kkval-interactive-dcf-calculator-build.md) |
| 2026-12-11 | Two rounds of live-vs-EDGAR auditing on kkval found systemic XBRL normalization bugs that inflated reverse-split/dilution flags (1,465 → 829 | Backfilled | 5b675e0, 0f1c7f5, acbc3a1, d99dc13 | [kkval-sec-xbrl-data-quality-audit](studies/2026-12-11-kkval-sec-xbrl-data-quality-audit.md) |
| 2026-12-08 | kkval migrated to Desktop Server; duplicate web+worker decommissioned; web capped 1G, worker 512M. | Backfilled | 047eca9f, 6bd01c51, 1e811eb377fe, 671e7891 | [kkops-unified-portfolio-ops-control-panel](studies/2026-12-08-kkops-unified-portfolio-ops-control-panel.md) |

## Failed / Reverted / Do-Not-Repeat
- **kkstake-web was repeatedly restarting due to hitting its PM2 max_memory_restart limit (18x in 7 days).** — The cap was set too tight (768M) relative to the app's normal footprint, causing unnecessary restarts that dropped in-flight work.
- **High swap usage (3.6 GiB NUC, 810 MB Desktop) looked like a memory incident but was not.** — Stale paged-out memory from earlier pressure, not active swapping — vmstat showed so=0 and both servers had 4-10 GiB free RAM. Treating it as low RAM would have led to an unnecessary upgrade.
- **Desktop Server apps had no max_memory_restart set (undefined), leaving the 7.1 GiB box unprotected.** — Without caps, a slow memory leak in any Next.js server or worker grows unbounded until the host swaps heavily or the kernel OOM-kills a random process (possibly Postgres).
- **Decommissioning duplicate PM2 apps triggered a flood of PM2 monitoring offline notifications.** — PM2+ (PM2 I/O) agent on both servers kept reporting the deleted apps as offline; the alerts were noise, not real outages.
- **Exposing a 'stop' control in the ops UI was rejected as too disruptive.** — Stopping services from a web panel is too risky for routine ops; only pull-rebase-rebuild-redeploy is safe as a single action.
- **Blanket-skipping older/newer >= 500x share ratio in detectReverseSplit** — It suppressed genuine 1:2000-scale reverse splits, causing a Buybacks feed regression (CPK/CSWC downward 1000x typos, BOTY/AERA at -99.9% to -100%) caught during post-deploy verification.
- **cloudflare-purge-cache not on server PATH** — Live API endpoints refreshed but cached HTML stock pages rely on natural s-maxage=60 / revalidate=3600 expiry.
- **institutional_holdings remained 0 rows after deploy** — Quarterly 13F job runs Sundays only; not triggered by bulk/form4 ingestion.
- **next build failed: ValuationCalculator client component pulled node:fs into browser bundle via ticker-directory.ts import.** — A 'use client' component transitively imported a server-only module (SEC client) that requires node:fs.
- **cloudflare-purge-cache not available on server 192.168.0.162.** — Not installed in server PATH; cache purge step could not run post-deploy.

## Open Questions & Revisit Triggers
- None recorded yet.
