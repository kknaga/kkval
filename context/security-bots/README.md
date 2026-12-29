# kkval.com — security-bots

## Current Truth & Invariants
- Backfilled from historical conversations; verify live code/metrics before assuming invariants are still current.

## Studies & Decisions Log
| Date | Bottom Line | Outcome / Action | Commit(s) | Study |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-12 | No bot-specific Disallow rules in robots.txt | Backfilled | — | [kktrace-vs-robots-txt-bot-blocking-gap](studies/2026-12-12-kktrace-vs-robots-txt-bot-blocking-gap.md) |

## Failed / Reverted / Do-Not-Repeat
- **Relying solely on kktrace for bot blocking without mirroring named User-Agent blocks in robots.txt** — Compliant bots read robots.txt to understand crawl policy; absence means they have no formal signal to self-politize, and search engines may index bot traffic as legitimate

## Open Questions & Revisit Triggers
- None recorded yet.
