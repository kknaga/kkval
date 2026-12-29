---
date: 2026-12-25
site: kkval
subject: metrics
status: current
superseded_by: null
bottom_line: "kkval.com is a root-only-route site (canonical unprefixed English); ops links must stay unprefixed."
tags: [metrics, telemetry, classification-bug, kkops, kktrace, clickhouse, embed, kkmet]
commits: [93091ca, 7b4b1be1]
conversation_id: be497482-df25-438c-8bac-3fb0c501f878
portfolio_ref: kknaga:context/metrics/studies/2026-12-25-embed-builder-traffic-misclassification-kkops-kk.md
---
# Embed Builder traffic spike was a kkops/kktrace classification bug (kkval slice)

Extracted from portfolio study: `kknaga:context/metrics/studies/2026-12-25-embed-builder-traffic-misclassification-kkops-kk.md`.

## kkval

- Root-only-route site; `normalizeExternalPageUrl` keeps these unprefixed.
