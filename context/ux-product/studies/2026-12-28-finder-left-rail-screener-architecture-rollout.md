---
date: 2026-12-28
site: kkval
subject: ux-product
status: current
superseded_by: null
bottom_line: "Deliberately modest change (commit 6ade9bd) - low-value site, so only the left-rail shell was ported, not the full facet rework."
tags: [ux-product, architecture, portfolio, screener, finder, deployment, kkval]
commits: [e55bcf6d, 45c68aa, f8bcc80, 6ade9bd, cbdc5b5, 1fde3e62]
conversation_id: 25b549aa-c000-4883-b3bb-2066320dda63
portfolio_ref: kknaga:context/ux-product/studies/2026-12-28-finder-left-rail-screener-architecture-rollout.md
---
# Collapsible Left-Rail Screener Architecture Rolled Out Across Four Sites (kkval slice)

Extracted from portfolio study: `kknaga:context/ux-product/studies/2026-12-28-finder-left-rail-screener-architecture-rollout.md`.

## kkval.com - commit `6ade9bd`

- `/screen` received the shared Tailwind v4 finder primitives but the change was intentionally kept small per owner decision ("I don't think it's worth much, so keep the change just modest").
- Deploy: PM2 `kkval-web`/`worker` on `:3002`; `https://kkval.com/screen` 200.
