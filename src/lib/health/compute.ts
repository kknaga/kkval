import type {
  EntityClass,
  HealthSummaryData,
  HealthVerdict,
  HealthWarning,
  MarginTrend,
} from "@/db/schema";
import { evaluateHealthMetrics } from "@/lib/health/evaluate";
import type {
  DetectedSplitEvent,
  NormalizedPeriod,
} from "@/lib/sec/xbrl-normalizer";

export interface LatestEarnings8kRef {
  filingDate: string;
  accn: string;
  primaryDocument: string | null;
}

export interface HealthSnapshotInput {
  cik: string;
  ticker: string;
  name: string;
  sic: string | null;
  taxonomies: string[];
  forms: string[];
  currency: string;
  fxRatePerUsd: number | null; // units of reporting currency per 1 USD (e.g., 1 for USD, 0.91 for EUR)
  annual: NormalizedPeriod[];
  quarterly: NormalizedPeriod[];
  detectedSplits?: DetectedSplitEvent[];
  latestEarnings8k?: LatestEarnings8kRef | null;
  offeringFilings12m: number;
  insiderBuyCount90d: number;
  insiderSellCount90d: number;
  insiderNetBuy90dUsd: number | null;
  topInstitutionalCount: number;
}

export interface ComputedHealthSnapshot {
  entityClass: EntityClass;
  isIndexable: boolean;
  verdict: HealthVerdict;
  cashRunwayMonths: number | null;
  isCashFlowPositive: boolean | null;
  quarterlyBurnNative: number | null;
  quarterlyBurnUsd: number | null;
  totalLiquidityNative: number | null;
  totalLiquidityUsd: number | null;
  shareDilution1yPct: number | null;
  shareDilution3yPct: number | null;
  possibleReverseSplit: boolean;
  debtToCashRatio: number | null;
  netCashUsd: number | null;
  fcfTtmNative: number | null;
  fcfTtmUsd: number | null;
  revenueTtmNative: number | null;
  revenueTtmUsd: number | null;
  revenueGrowthYoyPct: number | null;
  netMarginPct: number | null;
  operatingMarginPct: number | null;
  marginTrend: MarginTrend;
  offeringFilings12m: number;
  insiderNetBuy90dUsd: number | null;
  insiderBuyCount90d: number;
  insiderSellCount90d: number;
  topInstitutionalCount: number;
  warningsJson: HealthWarning[];
  summaryDataJson: HealthSummaryData;
}

export function classifyEntity(
  sic: string | null | undefined,
  taxonomies: string[],
  forms: string[],
): EntityClass {
  const sicNum = sic ? Number.parseInt(sic, 10) : NaN;
  if (sicNum === 6770 || taxonomies.includes("spac")) {
    return "spac";
  }
  if (
    (Number.isFinite(sicNum) && sicNum >= 6000 && sicNum <= 6499) ||
    sicNum === 6722 ||
    sicNum === 6726
  ) {
    return "financial";
  }
  if (sicNum === 6798) {
    return "reit";
  }
  if (Number.isFinite(sicNum) && sicNum >= 2833 && sicNum <= 2836) {
    return "biotech";
  }
  if (
    taxonomies.includes("ifrs-full") ||
    forms.some(
      (f) =>
        f === "20-F" ||
        f === "20-F/A" ||
        f === "40-F" ||
        f === "40-F/A" ||
        f === "6-K",
    )
  ) {
    return "foreign";
  }
  return "operating";
}

function daysBetween(startIso: string, endIso: string): number {
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return -1;
  return Math.round((e - s) / 86_400_000);
}

function toUsd(
  val: number | null,
  ratePerUsd: number | null | undefined,
): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  if (
    ratePerUsd === null ||
    ratePerUsd === undefined ||
    !Number.isFinite(ratePerUsd) ||
    ratePerUsd <= 0
  ) {
    return null;
  }
  return val / ratePerUsd;
}

function sumLatest4(
  quarterly: NormalizedPeriod[],
  annual: NormalizedPeriod[],
  pick: (p: NormalizedPeriod) => number | null,
): number | null {
  const latestAnnual = annual.find((p) => {
    const v = pick(p);
    return v !== null && Number.isFinite(v);
  });
  const q4 = quarterly.slice(0, 4);
  const q4Vals = q4
    .map((p) => ({ end: p.periodEnd, val: pick(p) }))
    .filter(
      (x): x is { end: string; val: number } =>
        x.val !== null && Number.isFinite(x.val),
    );

  if (q4.length === 4 && q4Vals.length === 4) {
    const spanDays = daysBetween(q4[3].periodEnd, q4[0].periodEnd);
    const isFreshVsAnnual =
      !latestAnnual || q4[0].periodEnd >= latestAnnual.periodEnd;
    if (isFreshVsAnnual && spanDays >= 240 && spanDays <= 330) {
      return q4Vals.reduce((acc, x) => acc + x.val, 0);
    }
  }

  if (latestAnnual) {
    return pick(latestAnnual);
  }

  if (q4Vals.length > 0) {
    if (q4Vals.length >= 2) {
      const spanDays = daysBetween(
        q4Vals[q4Vals.length - 1].end,
        q4Vals[0].end,
      );
      if (spanDays < 0 || spanDays > 330) {
        return null;
      }
    }
    // Annualize partial quarters only when no annual period exists
    const avg = q4Vals.reduce((a, b) => a + b.val, 0) / q4Vals.length;
    return avg * 4;
  }

  return null;
}

function findShareComparison(
  periods: NormalizedPeriod[],
  latestPeriod: NormalizedPeriod,
  targetYearsAgo: number,
): number | null {
  const latestTs = Date.parse(latestPeriod.periodEnd);
  const latestVal = latestPeriod.sharesOutstanding;
  if (!Number.isFinite(latestTs) || !latestVal || latestVal <= 0) return null;
  const latestTag = latestPeriod.provenanceJson.sharesOutstanding?.tag;
  const targetTs = latestTs - targetYearsAgo * 365.25 * 86_400_000;

  let bestSameTag: { diff: number; val: number } | null = null;
  let bestAny: { diff: number; val: number; tag?: string } | null = null;

  for (const p of periods) {
    if (p.sharesOutstanding === null || p.sharesOutstanding <= 0) continue;
    const ts = Date.parse(p.periodEnd);
    if (!Number.isFinite(ts)) continue;
    const diff = Math.abs(ts - targetTs);
    if (diff > 120 * 86_400_000) continue;

    const pTag = p.provenanceJson.sharesOutstanding?.tag;
    if (latestTag && pTag === latestTag) {
      if (!bestSameTag || diff < bestSameTag.diff) {
        bestSameTag = { diff, val: p.sharesOutstanding };
      }
    }
    if (!bestAny || diff < bestAny.diff) {
      bestAny = { diff, val: p.sharesOutstanding, tag: pTag };
    }
  }

  if (bestSameTag) return bestSameTag.val;
  if (!bestAny) return null;
  if (latestTag && bestAny.tag && latestTag !== bestAny.tag) {
    const ratio = latestVal / bestAny.val;
    if (ratio >= 20 || ratio <= 0.05) return null;
  }
  return bestAny.val;
}

function detectReverseSplit(
  periods: NormalizedPeriod[],
  referenceIso: string | null,
): boolean {
  const refTs = referenceIso ? Date.parse(referenceIso) : Date.now();
  const maxAgeMs = 730 * 86_400_000;
  const seenEnds = new Set<string>();
  const withShares: NormalizedPeriod[] = [];
  for (const p of periods) {
    if (p.sharesOutstanding === null || p.sharesOutstanding <= 0) continue;
    if (seenEnds.has(p.periodEnd)) continue;
    seenEnds.add(p.periodEnd);
    withShares.push(p);
    if (withShares.length >= 12) break;
  }
  for (let i = 0; i < withShares.length - 1; i++) {
    const newerTs = Date.parse(withShares[i].periodEnd);
    if (
      Number.isFinite(refTs) &&
      Number.isFinite(newerTs) &&
      refTs - newerTs > maxAgeMs
    ) {
      break;
    }
    const newer = withShares[i].sharesOutstanding!;
    const older = withShares[i + 1].sharesOutstanding!;
    const prevOlder = withShares[i + 2]?.sharesOutstanding;
    const nextNewer = i > 0 ? withShares[i - 1].sharesOutstanding : undefined;
    const invRatio = older / newer;
    const isExact1Mx = invRatio >= 950_000 && invRatio <= 1_050_000;
    const isExact1000x = invRatio >= 950 && invRatio <= 1050;
    if (
      isExact1Mx ||
      (isExact1000x &&
        (newer >= 10_000_000 ||
          withShares.some(
            (p, idx) =>
              idx !== i &&
              idx !== i + 1 &&
              Math.abs(p.sharesOutstanding! - newer) / newer <= 0.5,
          )))
    ) {
      continue;
    }
    // Ignore 1-period upward or downward sawtooth spikes (e.g. 24M -> 10k -> 24M or 55M -> 107M -> 55M)
    if (
      prevOlder !== undefined &&
      prevOlder !== null &&
      prevOlder > 0 &&
      Math.abs(newer - prevOlder) / prevOlder <= 0.35
    ) {
      continue;
    }
    if (
      nextNewer !== undefined &&
      nextNewer !== null &&
      nextNewer > 0 &&
      Math.abs(nextNewer - older) / older <= 0.35
    ) {
      continue;
    }
    // Ignore single-period cross-tag mismatch unless corroborated by the prior step
    const newerTag = withShares[i].provenanceJson.sharesOutstanding?.tag;
    const olderTag = withShares[i + 1].provenanceJson.sharesOutstanding?.tag;
    if (
      newerTag &&
      olderTag &&
      newerTag !== olderTag &&
      (prevOlder === undefined || prevOlder === null || prevOlder < older * 0.7)
    ) {
      continue;
    }
    // Abrupt >= 40% share drop in a single reporting step indicates a reverse split
    if ((newer - older) / older <= -0.4) {
      return true;
    }
  }
  return false;
}

const COMBINED_LIQUIDITY_TAGS = new Set([
  "CashCashEquivalentsAndShortTermInvestments",
  "CashAndMarketableSecurities",
  "CashCashEquivalentsAndMarketableSecurities",
]);

function getLatestFiledDate(period: NormalizedPeriod | null): string | null {
  if (!period) return null;
  let maxFiled: string | null = null;
  for (const prov of Object.values(period.provenanceJson)) {
    if (prov?.filed && (!maxFiled || prov.filed > maxFiled)) {
      maxFiled = prov.filed;
    }
  }
  return maxFiled;
}

function hasRecentDetectedReverseSplit(
  splits: DetectedSplitEvent[] | undefined,
  referenceIso: string | null,
): boolean {
  if (!splits || splits.length === 0) return false;
  const refTs = referenceIso ? Date.parse(referenceIso) : Date.now();
  if (!Number.isFinite(refTs)) return false;
  const maxAgeMs = 730 * 86_400_000;
  return splits.some((s) => {
    if (s.ratio > 0.6) return false;
    const cutoffTs = Date.parse(s.cutoffFiled);
    return Number.isFinite(cutoffTs) && refTs - cutoffTs <= maxAgeMs;
  });
}

export function computeHealthSnapshot(
  input: HealthSnapshotInput,
): ComputedHealthSnapshot {
  const entityClass = classifyEntity(input.sic, input.taxonomies, input.forms);
  const allCombined = [...input.quarterly, ...input.annual].sort((a, b) => {
    if (a.periodEnd !== b.periodEnd) {
      return a.periodEnd < b.periodEnd ? 1 : -1;
    }
    if (a.periodType !== b.periodType) {
      return a.periodType === "annual" ? -1 : 1;
    }
    return 0;
  });
  const latest = allCombined[0] ?? null;

  const latestLiquidityPeriod =
    allCombined.find((p) => p.totalLiquidity !== null) ?? null;
  const latestLiquidityNative = latestLiquidityPeriod?.totalLiquidity ?? null;
  const candidateDebtPeriod =
    allCombined.find((p) => p.totalDebt !== null) ?? null;
  const latestDebtPeriod =
    candidateDebtPeriod &&
    (!latestLiquidityPeriod ||
      Math.abs(
        daysBetween(candidateDebtPeriod.periodEnd, latestLiquidityPeriod.periodEnd),
      ) <= 370)
      ? candidateDebtPeriod
      : null;
  const latestDebtNative = latestDebtPeriod?.totalDebt ?? null;
  const candidateSharesPeriod =
    allCombined.find(
      (p) => p.sharesOutstanding !== null && p.sharesOutstanding > 0,
    ) ?? null;
  const latestShares =
    candidateSharesPeriod &&
    (!latest ||
      Math.abs(daysBetween(candidateSharesPeriod.periodEnd, latest.periodEnd)) <=
        370)
      ? candidateSharesPeriod
      : null;

  const ocfTtmNative = sumLatest4(
    input.quarterly,
    input.annual,
    (p) => p.operatingCashFlow,
  );
  const fcfTtmNative = sumLatest4(
    input.quarterly,
    input.annual,
    (p) => p.freeCashFlow,
  );
  const revenueTtmNative = sumLatest4(
    input.quarterly,
    input.annual,
    (p) => p.revenue,
  );
  const netIncomeTtmNative = sumLatest4(
    input.quarterly,
    input.annual,
    (p) => p.netIncome,
  );
  const opIncomeTtmNative = sumLatest4(
    input.quarterly,
    input.annual,
    (p) => p.operatingIncome,
  );

  const revenueTtmUsd = toUsd(revenueTtmNative, input.fxRatePerUsd);
  const MIN_MEANINGFUL_REVENUE_USD = 100_000;
  const hasMeaningfulRevenueTtm =
    revenueTtmUsd !== null
      ? revenueTtmUsd >= MIN_MEANINGFUL_REVENUE_USD
      : revenueTtmNative !== null && revenueTtmNative >= MIN_MEANINGFUL_REVENUE_USD;

  // Revenue YoY growth from latest 2 annual periods
  let revenueGrowthYoyPct: number | null = null;
  const revAnnuals = input.annual.filter(
    (p) => p.revenue !== null && p.revenue > 0,
  );
  if (revAnnuals.length >= 2) {
    const curr = revAnnuals[0].revenue!;
    const prev = revAnnuals[1].revenue!;
    const prevUsd = toUsd(prev, input.fxRatePerUsd);
    const hasMeaningfulPrev =
      prevUsd !== null
        ? prevUsd >= MIN_MEANINGFUL_REVENUE_USD
        : prev >= MIN_MEANINGFUL_REVENUE_USD;
    if (hasMeaningfulPrev) {
      revenueGrowthYoyPct = ((curr - prev) / Math.abs(prev)) * 100;
    }
  }

  // Margins & margin trend
  const netMarginPct =
    hasMeaningfulRevenueTtm && revenueTtmNative && netIncomeTtmNative !== null
      ? (netIncomeTtmNative / revenueTtmNative) * 100
      : null;
  const operatingMarginPct =
    hasMeaningfulRevenueTtm && revenueTtmNative && opIncomeTtmNative !== null
      ? (opIncomeTtmNative / revenueTtmNative) * 100
      : null;

  let marginTrend: MarginTrend = "unknown";
  if (revAnnuals.length >= 2) {
    const a0 = revAnnuals[0];
    const a1 = revAnnuals[1];
    if (
      a0.netIncome !== null &&
      a1.netIncome !== null &&
      a0.revenue &&
      a1.revenue
    ) {
      const m0 = (a0.netIncome / a0.revenue) * 100;
      const m1 = (a1.netIncome / a1.revenue) * 100;
      const delta = m0 - m1;
      if (delta >= 2) marginTrend = "expanding";
      else if (delta <= -2) marginTrend = "compressing";
      else marginTrend = "stable";
    }
  }

  // Share dilution
  const possibleReverseSplit =
    detectReverseSplit(allCombined, latest?.periodEnd ?? null) ||
    hasRecentDetectedReverseSplit(input.detectedSplits, latest?.periodEnd ?? null);
  let shareDilution1yPct: number | null = null;
  let shareDilution3yPct: number | null = null;
  if (latestShares?.sharesOutstanding) {
    const isShellOrScalingArtifact = (base: number, curr: number): boolean => {
      const ratio = curr / base;
      const invRatio = base / curr;
      return (
        (base <= 100_000 && ratio >= 100) ||
        (ratio >= 950 && ratio <= 1050) ||
        (invRatio >= 950 && invRatio <= 1050) ||
        (ratio >= 950_000 && ratio <= 1_050_000) ||
        (invRatio >= 950_000 && invRatio <= 1_050_000) ||
        invRatio >= 2.5
      );
    };
    const s1 = findShareComparison(allCombined, latestShares, 1);
    if (
      s1 &&
      s1 > 0 &&
      !isShellOrScalingArtifact(s1, latestShares.sharesOutstanding)
    ) {
      shareDilution1yPct =
        ((latestShares.sharesOutstanding - s1) / s1) * 100;
    }
    const s3 = findShareComparison(allCombined, latestShares, 3);
    if (
      s3 &&
      s3 > 0 &&
      !isShellOrScalingArtifact(s3, latestShares.sharesOutstanding)
    ) {
      shareDilution3yPct =
        ((latestShares.sharesOutstanding - s3) / s3) * 100;
    }
  }

  const {
    isCashFlowPositive,
    cashRunwayMonths,
    quarterlyBurnNative,
    debtToCashRatio,
    netCashUsd,
    warnings,
    verdict,
  } = evaluateHealthMetrics({
    entityClass,
    totalLiquidityNative: latestLiquidityNative,
    latestDebtNative,
    ocfTtmNative,
    fxRatePerUsd: input.fxRatePerUsd,
    shareDilution1yPct,
    possibleReverseSplit,
    offeringFilings12m: input.offeringFilings12m,
    marginTrend,
    insiderBuyCount90d: input.insiderBuyCount90d,
    insiderSellCount90d: input.insiderSellCount90d,
    insiderNetBuy90dUsd: input.insiderNetBuy90dUsd,
  });

  const totalLiquidityUsd = toUsd(latestLiquidityNative, input.fxRatePerUsd);
  const quarterlyBurnUsd = toUsd(quarterlyBurnNative, input.fxRatePerUsd);
  const fcfTtmUsd = toUsd(fcfTtmNative, input.fxRatePerUsd);

  // Indexability gate: exclude SPACs, thin shells, and defunct/delisted issuers (>915d stale)
  const MAX_INDEXABLE_PERIOD_AGE_DAYS = 915;
  const latestPeriodTs = latest?.periodEnd ? Date.parse(latest.periodEnd) : NaN;
  const isFresh =
    Number.isFinite(latestPeriodTs) &&
    Date.now() - latestPeriodTs <= MAX_INDEXABLE_PERIOD_AGE_DAYS * 86_400_000;

  const distinctPeriods = input.annual.length + input.quarterly.length;
  const hasCoreMetricCount = [
    revenueTtmNative !== null,
    netIncomeTtmNative !== null,
    latestLiquidityNative !== null,
    ocfTtmNative !== null,
  ].filter(Boolean).length;

  const isIndexable =
    entityClass !== "spac" &&
    distinctPeriods >= 2 &&
    hasCoreMetricCount >= 2 &&
    isFresh;

  const latestPeriodProv =
    latest?.provenanceJson.revenue ??
    latest?.provenanceJson.operatingCashFlow ??
    latest?.provenanceJson.netIncome ??
    latest?.provenanceJson.totalLiquidity ??
    latestLiquidityPeriod?.provenanceJson.totalLiquidity ??
    null;
  const latestPeriodForm = latestPeriodProv?.form ?? null;
  const latestPeriodFiled =
    getLatestFiledDate(latest) ?? latestPeriodProv?.filed ?? null;
  const latestLiquidityIncludesShortTermInv = latestLiquidityPeriod
    ? latestLiquidityPeriod.shortTermInvestments !== null ||
      COMBINED_LIQUIDITY_TAGS.has(
        latestLiquidityPeriod.provenanceJson.totalLiquidity?.tag ?? "",
      )
    : undefined;
  const hasNewerEarnings8k =
    Boolean(input.latestEarnings8k?.filingDate) &&
    Boolean(latestPeriodFiled) &&
    input.latestEarnings8k!.filingDate > latestPeriodFiled!;

  return {
    entityClass,
    isIndexable,
    verdict,
    cashRunwayMonths,
    isCashFlowPositive,
    quarterlyBurnNative,
    quarterlyBurnUsd,
    totalLiquidityNative: latestLiquidityNative,
    totalLiquidityUsd,
    shareDilution1yPct,
    shareDilution3yPct,
    possibleReverseSplit,
    debtToCashRatio,
    netCashUsd,
    fcfTtmNative,
    fcfTtmUsd,
    revenueTtmNative,
    revenueTtmUsd,
    revenueGrowthYoyPct,
    netMarginPct,
    operatingMarginPct,
    marginTrend,
    offeringFilings12m: input.offeringFilings12m,
    insiderNetBuy90dUsd: input.insiderNetBuy90dUsd,
    insiderBuyCount90d: input.insiderBuyCount90d,
    insiderSellCount90d: input.insiderSellCount90d,
    topInstitutionalCount: input.topInstitutionalCount,
    warningsJson: warnings,
    summaryDataJson: {
      ticker: input.ticker,
      name: input.name,
      entityClass,
      currency: input.currency,
      latestPeriodEnd: latest?.periodEnd ?? null,
      latestPeriodForm,
      latestPeriodFiled,
      totalLiquidityUsd,
      totalLiquidityNative: latestLiquidityNative,
      latestCashNative: latestLiquidityPeriod?.cashAndEquivalents ?? null,
      latestShortTermInvestmentsNative:
        latestLiquidityPeriod?.shortTermInvestments ?? null,
      latestDebtNative,
      latestLiquidityIncludesShortTermInv,
      newerEarnings8kDate: hasNewerEarnings8k
        ? input.latestEarnings8k!.filingDate
        : null,
      newerEarnings8kAccn: hasNewerEarnings8k
        ? input.latestEarnings8k!.accn
        : null,
      newerEarnings8kDoc: hasNewerEarnings8k
        ? input.latestEarnings8k!.primaryDocument
        : null,
      isCashFlowPositive,
      cashRunwayMonths,
      quarterlyBurnUsd,
      shareDilution1yPct,
      possibleReverseSplit,
      debtToCashRatio,
      netCashUsd,
      fcfTtmUsd,
      offeringFilings12m: input.offeringFilings12m,
      insiderBuyCount90d: input.insiderBuyCount90d,
      insiderSellCount90d: input.insiderSellCount90d,
      insiderNetBuy90dUsd: input.insiderNetBuy90dUsd,
    },
  };
}
