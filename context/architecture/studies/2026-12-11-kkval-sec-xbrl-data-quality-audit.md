---
date: 2026-12-11
site: kkval
subject: architecture
status: current
superseded_by: null
bottom_line: "Two rounds of live-vs-EDGAR auditing on kkval found systemic XBRL normalization bugs that inflated reverse-split/dilution flags (1,465 → 829 flagged companies), fabricated $141T net-cash figures from missing FX rates, and overstated FCF by mapping non-cash CapEx accruals as cash CapEx. Fixes landed in xbrl-normalizer.ts and compute.ts; post-deploy live DB shows neg_runway=0, future_period=0, missing FX=0, 5,906 indexable companies."
tags: [kkval, sec-edgar, xbrl, data-quality, reverse-split, fx-rates, capex, fcf]
commits: [5b675e0, 0f1c7f5, acbc3a1, d99dc13, e9b72c3]
conversation_id: a35fe517-e5b5-4b56-a85a-36d2667845eb
portfolio_ref: null
---
# kkval SEC XBRL data-quality audit: share, FX, CapEx fixes

**Bottom Line:** Two rounds of live-vs-EDGAR auditing on kkval found systemic XBRL normalization bugs that inflated reverse-split/dilution flags (1,465 → 829 flagged companies), fabricated $141T net-cash figures from missing FX rates, and overstated FCF by mapping non-cash CapEx accruals as cash CapEx. Fixes landed in xbrl-normalizer.ts and compute.ts; post-deploy live DB shows neg_runway=0, future_period=0, missing FX=0, 5,906 indexable companies.

# kkval SEC XBRL Data-Quality Audit (2 rounds)

**Scope:** kkval.com live DB + API vs official SEC EDGAR (companyfacts/submissions/daily index) and FX feeds.
**Commits:** 5b675e0, 0f1c7f5, acbc3a1, d99dc13, e9b72c3 (origin/main). Deploy to 192.168.0.162.

## Root Causes & Fixes

| Issue | Root cause | Fix | File |
|---|---|---|---|
| False reverse-split flags (1,465 companies) | YTD de-cumulation of weighted-avg shares (FY - YTD9 -> Q4) produced tiny/negative Q4 counts | `decumulate: false`, reject `<1` shares, IFRS split alignment | xbrl-normalizer.ts |
| $141T / $241B-$903B fake net cash | frankfurter.dev missing ARS/CLP/COP/PEN/KZT/VND/TWD; fallback=1 | Resolve missing FX rates | (FX feed) |
| Overstated FCF | `CapitalExpendituresIncurredButNotYetPaid` (non-cash accrual) mapped as cash CapEx; cash CapEx tags missing | Remove non-cash tag, add US GAAP + IFRS cash CapEx tags | xbrl-normalizer.ts |
| Sawtooth false reverse splits, ADS jumps | Per-period share-tag switching (outstanding vs weighted-avg) | Stabilize share tag selection | xbrl-normalizer.ts |
| Extreme margins/YoY on shells | No revenue floor; stale filings indexable | 915-day freshness gate + $100k revenue threshold | compute.ts |
| Form 4 evicting 10-K/20-F | Unbounded recent-filings slots | Reserve periodic/dilution slots | company-upsert.ts |

## FCF corrections (Round 2)
VZ $39.05B->$22.38B, LLY $30.65B->$19.66B, SHEL $42.86B->$23.92B, BP $24.49B->$11.27B, PBR $37.98B->$23.34B, RIO $16.83B->$4.50B.

## Metric movement
- flagged_rsplit: 1,465 -> 829
- indexable: 6,017 -> 5,906
- stale_pre_mid2024: 308 -> 4; extreme_net_margin: 469 -> 325; extreme_op_margin: 414 -> 276; extreme_rev_growth: 29 -> 7
- neg_runway=0, future_period=0, missing FX=0
- Tests: 40/40 -> 41/41; typecheck 0 errors; lint 0 errors (3 pre-existing warnings)

## Negative knowledge
- Blanket `older/newer >= 500x` skip in detectReverseSplit suppressed real 1:2000 splits -> Buybacks regression (CPK/CSWC/BOTY/AERA). Outlier filters must distinguish real splits from unit typos.
- `cloudflare-purge-cache` absent from server PATH; HTML pages rely on s-maxage=60/revalidate=3600 natural expiry.
- `institutional_holdings` stays 0 until Sunday 13F job (or manual `npm run ingest:13f`).

## Timeless invariants
- Never de-cumulate weighted-average share counts.
- Non-cash CapEx accruals must not be treated as cash CapEx.
- Never default missing FX to 1:1 USD.
- Do not switch share tags per period.
- Reserve filing-type slots so high-volume Form 4s cannot evict periodic filings.

## Timeless Invariants
- Never de-cumulate weighted-average share counts (FY - YTD9 -> Q4); it produces tiny/negative Q4 share numbers and false reverse-split flags.
- Reject share counts < 1 and treat >= 500x / ~1000x share jumps as unit-scaling typos, not real splits.
- CapitalExpendituresIncurredButNotYetPaid is a non-cash accrual, NOT cash CapEx — mapping it as cash CapEx overstates FCF.
- FX fallback of 1:1 USD silently inflates net cash for foreign-currency filers; missing rates must be resolved, not defaulted.
- Switching share tags per period (outstanding vs weighted-average) creates sawtooth false reverse splits and ADS-vs-ordinary jumps.
- High-volume Form 4 filings can evict 10-K/20-F rows from recent-filings slots unless slot types are reserved.

## Failed / Reverted / Do-Not-Repeat
- **Blanket-skipping older/newer >= 500x share ratio in detectReverseSplit** — It suppressed genuine 1:2000-scale reverse splits, causing a Buybacks feed regression (CPK/CSWC downward 1000x typos, BOTY/AERA at -99.9% to -100%) caught during post-deploy verification. *(Revisit: Any threshold-based outlier filter must be validated against both real splits and unit-scaling typos before blanket application.)*
- **cloudflare-purge-cache not on server PATH** — Live API endpoints refreshed but cached HTML stock pages rely on natural s-maxage=60 / revalidate=3600 expiry. *(Revisit: Install/alias the purge tool on 192.168.0.162 if immediate HTML cache invalidation is required post-deploy.)*
- **institutional_holdings remained 0 rows after deploy** — Quarterly 13F job runs Sundays only; not triggered by bulk/form4 ingestion. *(Revisit: Run npm run ingest:13f manually if 13F holdings are needed before the Sunday cycle.)*
