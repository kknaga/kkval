---
date: 2026-12-08
site: kkval
subject: architecture
status: current
superseded_by: null
bottom_line: "kkval migrated to Desktop Server; duplicate web+worker decommissioned; web capped 1G, worker 512M."
tags: [kkops, pm2, server-telemetry, decommission, swap, brute-force-auth, cloudflare-tunnel, nextjs]
commits: [047eca9f, 6bd01c51, 1e811eb377fe, 671e7891, fce67b258a96]
conversation_id: a42c1b4f-1b07-4d03-b3a9-7abfcd862458
portfolio_ref: kknaga:context/architecture/studies/2026-12-08-kkops-unified-portfolio-ops-control-panel.md
---
# kkops Unified Ops Panel: Server Telemetry, Auth, Decommission (kkval slice)

Extracted from portfolio study: `kknaga:context/architecture/studies/2026-12-08-kkops-unified-portfolio-ops-control-panel.md`.

kkval.com points to big-server tunnel. Duplicate kkval-web and kkval-worker deleted from NUC. Desktop caps: web 1024 MB (~150 MB normal), worker 512 MB (~21 MB normal).
