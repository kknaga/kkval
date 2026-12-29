# kkval.com — Metrics & Retention

## Current Truth & Invariants
- **Quadrant:** 3. Leaky Bucket.
- **28d baseline (Nov 26 launch):** 10,278 impr, 3 clicks (**0.03% CTR**, pos 26.0), weekly `0 -> 0`. GA4 org: 10 sess, **80.0% bounce**, **6.4s eng**, **1.00 v/s**, 0.0% ret.
- **Googlebot 48h:** 30 hits (93.3% OK). Peaked 1,223 impr/day (Dec 7) -> collapsed Dec 13-16 (337 -> 4/day).

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-25 | kkval.com is a root-only-route site (canonical unprefixed English); ops links must stay unprefixed. | Backfilled | 93091ca, 7b4b1be1 | [embed-builder-traffic-misclassification-kkops-kk](studies/2026-12-25-embed-builder-traffic-misclassification-kkops-kk.md) |
| 2026-12-26 | 10,278 impressions but 0.03% CTR, 80% bounce, 6.4s engagement, 1.0 views/session. Needs clearer user value hook before any SEO investment. | Backfilled | 292c0bdf, a5cdfe22, 52f9fb8, 7f08c1b | [new-sites-vs-established-domain-google-traffic-r](studies/2026-12-26-new-sites-vs-established-domain-google-traffic-r.md) |
| 2026-12-26 | Hit YMYL Finance wall (10.3K impr -> 3 clicks, 0.03% CTR, pos 26.0) with 80% bounce and 6.4s avg engagement. | Baseline captured; see backlog | — | [search-opportunity-retention](studies/2026-12-26-search-opportunity-retention.md) |

## Failed / Reverted / Do-Not-Repeat
- **Do not invest in mass programmatic page expansion before solving the core value hook** (80% bounce / 6.4s dwell).
- **Vibe-coded standalone sites (insiderarchive, polymonk, kkmeds, kkval) without deep user understanding** — User explicitly stated: 'I completely vibe-coded them, so they are not really a good match.' Without understanding what users are looking for, features don't work regardless of prompt quality. These sites show collapsed traffic post-honeymoon cliff with weak retention.
- **SkinSite /compare numeric pair URLs matching unrelated queries** — Old numeric URLs (/compare/25081/98040) returning 410 Gone were still draining from Google's index, and locale titles said '3D Skin Comparison' with zero mention of 'LoL' or 'League of Legends'. Google classified 'compare skin' as skincare product comparison.
- **KKMET 3D Champion Randomizer blocking roll cadence** — 75–80% of users toggle 3D back to 2D immediately. Randomizer users spam-roll like a slot machine; waiting on WebGL load breaks the cadence. Only 3.0 rolls/user in 3D vs 12.7 in 2D.
- **kkjax.com removing dynamic summoner profiles from sitemap** — Intentionally removed to avoid sitemap bloat, but this left only ~21 locale homepages competing against massive incumbents (op.gg, u.gg, leagueofgraphs), killing Google Search surface entirely (258 impr/28d).
- **Believing the Embed Builder traffic spike reflected real user interest** — It was a kkops/kktrace path-classification bug — `/embed/stage` iframes on kkmet.com were misrouted into the `embed_builder` bucket, inflating it ~10-20x.
- **Ops dashboard links without a language prefix** — Unprefixed routes 404 on language-prefixed sites (e.g. kkjax `/en/summoner/...`); root-only routes like `/embed/*` on lolskin.info must stay unprefixed or they also 404.

## Open Questions & Revisit Triggers
- Re-evaluate product positioning and landing-page value hook before scaling SEO.
