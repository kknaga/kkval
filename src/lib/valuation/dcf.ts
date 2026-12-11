import type { EntityClass, FinancialPeriodRow, MarginTrend } from "@/db/schema";
import type { FullCompanyProfile } from "@/lib/queries/companies";

export interface DcfInputs {
  baseRevenueM: number;
  revenueGrowthPct: number;
  fcfMarginPct: number;
  discountRatePct: number;
  terminalGrowthPct: number;
  projectionYears: 5 | 10;
  totalLiquidityM: number;
  totalDebtM: number;
  sharesOutstandingM: number;
  currentPrice: number | null;
}

export interface DcfYearProjection {
  year: number;
  revenueM: number;
  fcfM: number;
  discountFactor: number;
  presentValueM: number;
}

export interface DcfSensitivityGrid {
  discountRates: number[];
  growthRates: number[];
  cells: Array<Array<number | null>>;
}

export type DcfValidationError =
  | "invalid_revenue"
  | "invalid_shares"
  | "discount_le_terminal";

export type DcfResult =
  | {
      valid: true;
      projections: DcfYearProjection[];
      sumPvFcfM: number;
      terminalValueM: number;
      pvTerminalValueM: number;
      terminalShareOfEvPct: number | null;
      enterpriseValueM: number;
      netCashM: number;
      equityValueM: number;
      intrinsicValuePerShare: number;
      upsidePct: number | null;
      marginOfSafetyPct: number | null;
      sensitivity: DcfSensitivityGrid;
    }
  | {
      valid: false;
      error: DcfValidationError;
    };

export interface CalculatorCompanyPreset {
  ticker: string;
  name: string;
  exchange: string | null;
  entityClass: EntityClass;
  sicDescription: string | null;
  currency: string;
  latestPeriodEnd: string | null;
  inputs: DcfInputs;
  reference: {
    trailingRevGrowthPct: number | null;
    trailingFcfMarginPct: number | null;
    operatingMarginPct: number | null;
    netMarginPct: number | null;
    fcfTtmM: number | null;
    latestCashM: number | null;
    latestShortTermInvM: number | null;
    latestLiquidityIncludesShortTermInv: boolean | null;
  };
  health: {
    ocfTtmM: number | null;
    shareDilution1yPct: number | null;
    possibleReverseSplit: boolean;
    offeringFilings12m: number;
    marginTrend: MarginTrend;
    insiderBuyCount90d: number;
    insiderSellCount90d: number;
    insiderNetBuy90dUsd: number | null;
  };
}

export const POPULAR_CALCULATOR_TICKERS = [
  "AAPL",
  "MSFT",
  "NVDA",
  "GOOGL",
  "LLY",
  "RGTI",
] as const;

export const DEFAULT_MANUAL_INPUTS: DcfInputs = {
  baseRevenueM: 1000,
  revenueGrowthPct: 12,
  fcfMarginPct: 20,
  discountRatePct: 10,
  terminalGrowthPct: 2.5,
  projectionYears: 5,
  totalLiquidityM: 300,
  totalDebtM: 100,
  sharesOutstandingM: 100,
  currentPrice: null,
};

export const DEFAULT_MANUAL_HEALTH: CalculatorCompanyPreset["health"] = {
  ocfTtmM: 240,
  shareDilution1yPct: 1.5,
  possibleReverseSplit: false,
  offeringFilings12m: 0,
  marginTrend: "stable",
  insiderBuyCount90d: 0,
  insiderSellCount90d: 0,
  insiderNetBuy90dUsd: null,
};

function computeIntrinsicPerShareCore(inputs: {
  baseRevenueM: number;
  revenueGrowthPct: number;
  fcfMarginPct: number;
  discountRatePct: number;
  terminalGrowthPct: number;
  projectionYears: 5 | 10;
  totalLiquidityM: number;
  totalDebtM: number;
  sharesOutstandingM: number;
}) {
  const g = inputs.revenueGrowthPct / 100;
  const m = inputs.fcfMarginPct / 100;
  const r = inputs.discountRatePct / 100;
  const gTerm = inputs.terminalGrowthPct / 100;

  const projections: DcfYearProjection[] = [];
  let sumPvFcfM = 0;

  for (let year = 1; year <= inputs.projectionYears; year++) {
    const revenueM = inputs.baseRevenueM * Math.pow(1 + g, year);
    const fcfM = revenueM * m;
    const discountFactor = Math.pow(1 + r, year);
    const presentValueM = fcfM / discountFactor;
    projections.push({
      year,
      revenueM,
      fcfM,
      discountFactor,
      presentValueM,
    });
    sumPvFcfM += presentValueM;
  }

  const finalFcfM = projections[projections.length - 1]?.fcfM ?? 0;
  const fcfNextM = finalFcfM * (1 + gTerm);
  const terminalValueM = fcfNextM / (r - gTerm);
  const pvTerminalValueM =
    terminalValueM / Math.pow(1 + r, inputs.projectionYears);
  const enterpriseValueM = sumPvFcfM + pvTerminalValueM;
  const netCashM = inputs.totalLiquidityM - inputs.totalDebtM;
  const equityValueM = enterpriseValueM + netCashM;
  const intrinsicValuePerShare = equityValueM / inputs.sharesOutstandingM;

  return {
    projections,
    sumPvFcfM,
    terminalValueM,
    pvTerminalValueM,
    enterpriseValueM,
    netCashM,
    equityValueM,
    intrinsicValuePerShare,
  };
}

/**
 * Computes a 2-stage Free Cash Flow Discounted Cash Flow (DCF) valuation
 * and a 3x3 sensitivity matrix across discount rates and Stage-1 growth rates.
 */
export function computeDcfValuation(inputs: DcfInputs): DcfResult {
  if (!Number.isFinite(inputs.baseRevenueM) || inputs.baseRevenueM <= 0) {
    return { valid: false, error: "invalid_revenue" };
  }
  if (
    !Number.isFinite(inputs.sharesOutstandingM) ||
    inputs.sharesOutstandingM <= 0
  ) {
    return { valid: false, error: "invalid_shares" };
  }
  if (
    !Number.isFinite(inputs.discountRatePct) ||
    !Number.isFinite(inputs.terminalGrowthPct) ||
    inputs.discountRatePct <= inputs.terminalGrowthPct
  ) {
    return { valid: false, error: "discount_le_terminal" };
  }

  const safeInputs = {
    baseRevenueM: inputs.baseRevenueM,
    revenueGrowthPct: Number.isFinite(inputs.revenueGrowthPct)
      ? inputs.revenueGrowthPct
      : 0,
    fcfMarginPct: Number.isFinite(inputs.fcfMarginPct) ? inputs.fcfMarginPct : 0,
    discountRatePct: inputs.discountRatePct,
    terminalGrowthPct: inputs.terminalGrowthPct,
    projectionYears: (inputs.projectionYears === 10 ? 10 : 5) as 5 | 10,
    totalLiquidityM: Number.isFinite(inputs.totalLiquidityM)
      ? inputs.totalLiquidityM
      : 0,
    totalDebtM: Number.isFinite(inputs.totalDebtM) ? inputs.totalDebtM : 0,
    sharesOutstandingM: inputs.sharesOutstandingM,
  };

  const core = computeIntrinsicPerShareCore(safeInputs);
  const terminalShareOfEvPct =
    core.enterpriseValueM !== 0
      ? (core.pvTerminalValueM / core.enterpriseValueM) * 100
      : null;

  let upsidePct: number | null = null;
  let marginOfSafetyPct: number | null = null;
  if (
    inputs.currentPrice !== null &&
    Number.isFinite(inputs.currentPrice) &&
    inputs.currentPrice > 0
  ) {
    upsidePct =
      ((core.intrinsicValuePerShare - inputs.currentPrice) /
        inputs.currentPrice) *
      100;
    marginOfSafetyPct =
      core.intrinsicValuePerShare > 0
        ? ((core.intrinsicValuePerShare - inputs.currentPrice) /
            core.intrinsicValuePerShare) *
          100
        : null;
  }

  const discountRates = [
    Math.round((safeInputs.discountRatePct - 1) * 10) / 10,
    Math.round(safeInputs.discountRatePct * 10) / 10,
    Math.round((safeInputs.discountRatePct + 1) * 10) / 10,
  ];
  const growthRates = [
    Math.round((safeInputs.revenueGrowthPct - 3) * 10) / 10,
    Math.round(safeInputs.revenueGrowthPct * 10) / 10,
    Math.round((safeInputs.revenueGrowthPct + 3) * 10) / 10,
  ];

  const cells = discountRates.map((dr) =>
    growthRates.map((gr) => {
      if (dr <= safeInputs.terminalGrowthPct) return null;
      const res = computeIntrinsicPerShareCore({
        ...safeInputs,
        discountRatePct: dr,
        revenueGrowthPct: gr,
      });
      return Number.isFinite(res.intrinsicValuePerShare)
        ? res.intrinsicValuePerShare
        : null;
    }),
  );

  return {
    valid: true,
    ...core,
    terminalShareOfEvPct,
    upsidePct,
    marginOfSafetyPct,
    sensitivity: {
      discountRates,
      growthRates,
      cells,
    },
  };
}

function daysBetween(startIso: string, endIso: string): number {
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return -1;
  return Math.round((e - s) / 86_400_000);
}

function sumLatest4Periods(
  quarterly: FinancialPeriodRow[],
  annual: FinancialPeriodRow[],
  pick: (p: FinancialPeriodRow) => number | null,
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
    const avg = q4Vals.reduce((a, b) => a + b.val, 0) / q4Vals.length;
    return avg * 4;
  }

  return null;
}

function toMillions(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const m = val / 1_000_000;
  if (Math.abs(m) >= 1) return Math.round(m * 100) / 100;
  return Math.round(m * 10_000) / 10_000;
}

function clampAndRound(val: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped * 10) / 10;
}

/**
 * Converts a full kkval company profile (fundamentals + health snapshot)
 * into default inputs and live health baselines for the interactive calculator.
 */
export function buildCalculatorPresetFromProfile(
  profile: FullCompanyProfile,
): CalculatorCompanyPreset {
  const { company, snapshot, annual, quarterly } = profile;
  const currency = company.reportingCurrency || "USD";

  const combined = [...quarterly, ...annual].sort((a, b) => {
    if (a.periodEnd !== b.periodEnd) {
      return a.periodEnd < b.periodEnd ? 1 : -1;
    }
    if (a.periodType !== b.periodType) {
      return a.periodType === "annual" ? -1 : 1;
    }
    return 0;
  });

  const revenueTtmNative =
    snapshot?.revenueTtmNative ??
    sumLatest4Periods(quarterly, annual, (p) => p.revenue);
  const fcfTtmNative =
    snapshot?.fcfTtmNative ??
    sumLatest4Periods(quarterly, annual, (p) => p.freeCashFlow);
  const ocfTtmNative = sumLatest4Periods(
    quarterly,
    annual,
    (p) => p.operatingCashFlow,
  );

  const latestLiquidityPeriod =
    combined.find((p) => p.totalLiquidity !== null) ?? null;
  const totalLiquidityNative =
    snapshot?.totalLiquidityNative ?? latestLiquidityPeriod?.totalLiquidity ?? null;

  const latestDebtPeriod = combined.find((p) => p.totalDebt !== null) ?? null;
  const latestDebtNative =
    snapshot?.summaryDataJson.latestDebtNative ?? latestDebtPeriod?.totalDebt ?? null;

  const latestSharesPeriod =
    combined.find(
      (p) => p.sharesOutstanding !== null && p.sharesOutstanding > 0,
    ) ?? null;
  const sharesNative = latestSharesPeriod?.sharesOutstanding ?? null;

  const baseRevenueM = toMillions(revenueTtmNative) ?? 0;
  const totalLiquidityM = toMillions(totalLiquidityNative) ?? 0;
  const totalDebtM = toMillions(latestDebtNative) ?? 0;
  const sharesOutstandingM = toMillions(sharesNative) ?? 0;
  const fcfTtmM = toMillions(fcfTtmNative);
  const ocfTtmM = toMillions(ocfTtmNative);

  let trailingRevGrowthPct = snapshot?.revenueGrowthYoyPct ?? null;
  if (trailingRevGrowthPct === null) {
    const revAnnuals = annual.filter(
      (p) => p.revenue !== null && p.revenue > 0,
    );
    if (revAnnuals.length >= 2) {
      const curr = revAnnuals[0].revenue!;
      const prev = revAnnuals[1].revenue!;
      trailingRevGrowthPct = ((curr - prev) / Math.abs(prev)) * 100;
    }
  }

  const trailingFcfMarginPct =
    revenueTtmNative && revenueTtmNative > 0 && fcfTtmNative !== null
      ? (fcfTtmNative / revenueTtmNative) * 100
      : null;

  const defaultGrowthPct =
    trailingRevGrowthPct !== null && Number.isFinite(trailingRevGrowthPct)
      ? clampAndRound(trailingRevGrowthPct, -20, 40)
      : 8;

  const rawMarginSource =
    trailingFcfMarginPct ?? snapshot?.operatingMarginPct ?? null;
  const defaultFcfMarginPct =
    rawMarginSource !== null && Number.isFinite(rawMarginSource)
      ? clampAndRound(rawMarginSource, -50, 75)
      : 15;

  return {
    ticker: company.ticker,
    name: company.name,
    exchange: company.exchange,
    entityClass: company.entityClass,
    sicDescription: company.sicDescription,
    currency,
    latestPeriodEnd:
      snapshot?.summaryDataJson.latestPeriodEnd ??
      combined[0]?.periodEnd ??
      null,
    inputs: {
      baseRevenueM,
      revenueGrowthPct: defaultGrowthPct,
      fcfMarginPct: defaultFcfMarginPct,
      discountRatePct: 10,
      terminalGrowthPct: 2.5,
      projectionYears: 5,
      totalLiquidityM,
      totalDebtM,
      sharesOutstandingM,
      currentPrice: null,
    },
    reference: {
      trailingRevGrowthPct,
      trailingFcfMarginPct,
      operatingMarginPct: snapshot?.operatingMarginPct ?? null,
      netMarginPct: snapshot?.netMarginPct ?? null,
      fcfTtmM,
      latestCashM: toMillions(
        snapshot?.summaryDataJson.latestCashNative ??
          latestLiquidityPeriod?.cashAndEquivalents,
      ),
      latestShortTermInvM: toMillions(
        snapshot?.summaryDataJson.latestShortTermInvestmentsNative ??
          latestLiquidityPeriod?.shortTermInvestments,
      ),
      latestLiquidityIncludesShortTermInv:
        snapshot?.summaryDataJson.latestLiquidityIncludesShortTermInv ?? null,
    },
    health: {
      ocfTtmM,
      shareDilution1yPct: snapshot?.shareDilution1yPct ?? null,
      possibleReverseSplit: snapshot?.possibleReverseSplit ?? false,
      offeringFilings12m: snapshot?.offeringFilings12m ?? 0,
      marginTrend: snapshot?.marginTrend ?? "unknown",
      insiderBuyCount90d: snapshot?.insiderBuyCount90d ?? 0,
      insiderSellCount90d: snapshot?.insiderSellCount90d ?? 0,
      insiderNetBuy90dUsd: snapshot?.insiderNetBuy90dUsd ?? null,
    },
  };
}
