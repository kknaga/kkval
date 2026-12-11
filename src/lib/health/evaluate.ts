import type {
  EntityClass,
  HealthVerdict,
  HealthWarning,
  MarginTrend,
} from "@/db/schema";

export interface EvaluateHealthInput {
  entityClass: EntityClass;
  totalLiquidityNative: number | null;
  latestDebtNative: number | null;
  ocfTtmNative: number | null;
  fxRatePerUsd?: number | null;
  shareDilution1yPct: number | null;
  possibleReverseSplit: boolean;
  offeringFilings12m: number;
  marginTrend: MarginTrend;
  insiderBuyCount90d: number;
  insiderSellCount90d: number;
  insiderNetBuy90dUsd: number | null;
}

export interface EvaluatedHealthMetrics {
  isCashFlowPositive: boolean | null;
  cashRunwayMonths: number | null;
  quarterlyBurnNative: number | null;
  debtToCashRatio: number | null;
  netCashNative: number | null;
  netCashUsd: number | null;
  warnings: HealthWarning[];
  verdict: HealthVerdict;
}

function toUsd(
  val: number | null,
  ratePerUsd: number | null | undefined,
): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  if (ratePerUsd === null || ratePerUsd === undefined || !Number.isFinite(ratePerUsd) || ratePerUsd <= 0) {
    return null;
  }
  return val / ratePerUsd;
}

/**
 * Evaluates cash runway, debt-to-cash, net cash, warnings, and overall health verdict
 * using kkval's standard financial health thresholds.
 */
export function evaluateHealthMetrics(
  input: EvaluateHealthInput,
): EvaluatedHealthMetrics {
  const {
    entityClass,
    totalLiquidityNative,
    latestDebtNative,
    ocfTtmNative,
    fxRatePerUsd = 1,
    shareDilution1yPct,
    possibleReverseSplit,
    offeringFilings12m,
    marginTrend,
    insiderBuyCount90d,
    insiderSellCount90d,
    insiderNetBuy90dUsd,
  } = input;

  let isCashFlowPositive: boolean | null = null;
  let cashRunwayMonths: number | null = null;
  let quarterlyBurnNative: number | null = null;

  if (
    entityClass !== "spac" &&
    entityClass !== "financial" &&
    ocfTtmNative !== null &&
    Number.isFinite(ocfTtmNative)
  ) {
    if (ocfTtmNative >= 0) {
      isCashFlowPositive = true;
      quarterlyBurnNative = 0;
    } else {
      isCashFlowPositive = false;
      quarterlyBurnNative = Math.abs(ocfTtmNative) / 4;
      if (
        totalLiquidityNative !== null &&
        Number.isFinite(totalLiquidityNative) &&
        quarterlyBurnNative > 0
      ) {
        cashRunwayMonths = Math.max(
          0,
          totalLiquidityNative / (Math.abs(ocfTtmNative) / 12),
        );
      }
    }
  }

  const debtToCashRatio =
    entityClass !== "financial" &&
    latestDebtNative !== null &&
    Number.isFinite(latestDebtNative) &&
    totalLiquidityNative !== null &&
    Number.isFinite(totalLiquidityNative) &&
    totalLiquidityNative > 0
      ? latestDebtNative / totalLiquidityNative
      : null;

  const totalLiquidityUsd = toUsd(totalLiquidityNative, fxRatePerUsd);
  const latestDebtUsd = toUsd(latestDebtNative, fxRatePerUsd);
  const hasKnownDebt =
    latestDebtNative !== null && Number.isFinite(latestDebtNative);
  const netCashNative =
    totalLiquidityNative !== null &&
    Number.isFinite(totalLiquidityNative) &&
    hasKnownDebt
      ? totalLiquidityNative - latestDebtNative
      : null;
  const netCashUsd =
    totalLiquidityUsd !== null && latestDebtUsd !== null
      ? totalLiquidityUsd - latestDebtUsd
      : null;

  const warnings: HealthWarning[] = [];

  if (entityClass === "spac") {
    warnings.push({ code: "sector_excluded_spac", severity: "info" });
  } else if (entityClass === "financial") {
    warnings.push({ code: "sector_excluded_financial", severity: "info" });
  } else {
    if (cashRunwayMonths !== null) {
      if (cashRunwayMonths < 6) {
        warnings.push({
          code: "runway_critical",
          severity: "critical",
          params: { months: Math.round(cashRunwayMonths * 10) / 10 },
        });
      } else if (cashRunwayMonths < 12) {
        warnings.push({
          code: "runway_short",
          severity: "warn",
          params: { months: Math.round(cashRunwayMonths * 10) / 10 },
        });
      } else if (cashRunwayMonths < 24) {
        warnings.push({
          code: "runway_watch",
          severity: "info",
          params: { months: Math.round(cashRunwayMonths * 10) / 10 },
        });
      }
    } else if (isCashFlowPositive) {
      warnings.push({ code: "cash_flow_positive", severity: "good" });
    }
  }

  if (possibleReverseSplit) {
    warnings.push({ code: "possible_reverse_split", severity: "warn" });
  } else if (shareDilution1yPct !== null && Number.isFinite(shareDilution1yPct)) {
    if (shareDilution1yPct >= 25) {
      warnings.push({
        code: "heavy_dilution",
        severity: "critical",
        params: { pct: Math.round(shareDilution1yPct * 10) / 10 },
      });
    } else if (shareDilution1yPct >= 10) {
      warnings.push({
        code: "moderate_dilution",
        severity: "warn",
        params: { pct: Math.round(shareDilution1yPct * 10) / 10 },
      });
    }
  }

  if (offeringFilings12m > 0) {
    warnings.push({
      code: "offering_filings_active",
      severity: offeringFilings12m >= 2 ? "warn" : "info",
      params: { count: offeringFilings12m },
    });
  }

  if (debtToCashRatio !== null && debtToCashRatio >= 2) {
    warnings.push({
      code: "high_debt_to_cash",
      severity: "warn",
      params: { ratio: Math.round(debtToCashRatio * 10) / 10 },
    });
  } else if (netCashUsd !== null && netCashUsd > 0 && isCashFlowPositive) {
    warnings.push({ code: "net_cash_surplus", severity: "good" });
  }

  if (marginTrend === "compressing") {
    warnings.push({ code: "margin_compressing", severity: "warn" });
  }

  if (insiderBuyCount90d >= 2 && (insiderNetBuy90dUsd ?? 0) > 50_000) {
    warnings.push({
      code: "insider_buying_cluster",
      severity: "good",
      params: { count: insiderBuyCount90d },
    });
  } else if (
    insiderSellCount90d >= 4 &&
    (insiderNetBuy90dUsd ?? 0) < -1_000_000
  ) {
    warnings.push({
      code: "insider_heavy_selling",
      severity: "info",
      params: { count: insiderSellCount90d },
    });
  }

  let verdict: HealthVerdict = "healthy";
  if (entityClass === "spac") {
    verdict = "excluded";
  } else if (
    (cashRunwayMonths !== null && cashRunwayMonths < 6) ||
    (cashRunwayMonths !== null &&
      cashRunwayMonths < 12 &&
      (shareDilution1yPct ?? 0) >= 25)
  ) {
    verdict = "critical";
  } else if (
    (cashRunwayMonths !== null && cashRunwayMonths < 12) ||
    (!possibleReverseSplit && (shareDilution1yPct ?? 0) >= 25) ||
    possibleReverseSplit
  ) {
    verdict = "high_risk";
  } else if (
    (cashRunwayMonths !== null && cashRunwayMonths < 24) ||
    (!possibleReverseSplit && (shareDilution1yPct ?? 0) >= 10) ||
    (debtToCashRatio !== null && debtToCashRatio >= 2.5)
  ) {
    verdict = "watch";
  }

  return {
    isCashFlowPositive,
    cashRunwayMonths,
    quarterlyBurnNative,
    debtToCashRatio,
    netCashNative,
    netCashUsd,
    warnings,
    verdict,
  };
}
