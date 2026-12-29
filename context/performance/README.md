# kkval.com — performance

## Current Truth & Invariants
- Backfilled from historical conversations; verify live code/metrics before assuming invariants are still current.

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-22 | HTML p95 501ms→162ms. | Backfilled | b0979715, 0e8edcfa6dc6, e110cb52, ca1e444f9bdd | [skindb-portfolio-posture-and-prompting-meta-audi](studies/2026-12-22-skindb-portfolio-posture-and-prompting-meta-audi.md) |

## Failed / Reverted / Do-Not-Repeat
- **skindb NUC build OOM-killed repeatedly** — Missing /*turbopackIgnore: true*/ on CACHE_ROOT and AUDIO_CACHE_ROOT made Turbopack trace the 11GB / 36k-file data/lol3d-cache directory.
- **kkrev 16 HTTP 500s on /vehicles/... pages (up from 2)** — DYNAMIC_SERVER_USAGE thrown during Server Component render.
- **React #418 hydration mismatches persist on sibling sites** — toLocaleString() without fixed locale; raily 56, insiderarchive 30, kkjax 15, skindb 10 beacons in 13h.
- **skindb /logo.webp image errors (945 beacons) despite origin returning 200 OK** — Unknown — possibly Service Worker / Cloudflare / adblock / broken image tag.

## Open Questions & Revisit Triggers
- None recorded yet.
