# kkval.com — Metrics & Retention

## Current Truth & Invariants
- **Quadrant:** 3. Leaky Bucket.
- **28d baseline (Nov 26 launch):** 10,278 impr, 3 clicks (**0.03% CTR**, pos 26.0), weekly `0 -> 0`. GA4 org: 10 sess, **80.0% bounce**, **6.4s eng**, **1.00 v/s**, 0.0% ret.
- **Googlebot 48h:** 30 hits (93.3% OK). Peaked 1,223 impr/day (Dec 7) -> collapsed Dec 13-16 (337 -> 4/day).

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-26 | Hit YMYL Finance wall (10.3K impr -> 3 clicks, 0.03% CTR, pos 26.0) with 80% bounce and 6.4s avg engagement. | Baseline captured; see backlog | — | [search-opportunity-retention](studies/2026-12-26-search-opportunity-retention.md) |

## Failed / Reverted / Do-Not-Repeat
- **Do not invest in mass programmatic page expansion before solving the core value hook** (80% bounce / 6.4s dwell).

## Open Questions & Revisit Triggers
- Re-evaluate product positioning and landing-page value hook before scaling SEO.
