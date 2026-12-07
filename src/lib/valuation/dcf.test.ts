import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CompanyRow, FinancialPeriodRow } from "@/db/schema";
import type { FullCompanyProfile } from "@/lib/queries/companies";
import { buildCalculatorPresetFromProfile, computeDcfValuation } from "./dcf";

function makePeriod(
  overrides: Partial<FinancialPeriodRow>,
): FinancialPeriodRow {
  return {
    cik: "0000320193",
    periodType: "annual",
    periodEnd: "2025-09-30",
    fiscalYear: 2025,
    fiscalPeriod: "FY",
    currency: "USD",
    revenue: 100_000_000_000,
    grossProfit: 45_000_000_000,
    operatingIncome: 30_000_000_000,
    netIncome: 25_000_000_000,
    cashAndEquivalents: 30_000_000_000,
    shortTermInvestments: 20_000_000_000,
    totalLiquidity: 50_000_000_000,
    operatingCashFlow: 32_000_000_000,
    capex: 4_000_000_000,
    freeCashFlow: 28_000_000_000,
    totalDebt: 20_000_000_000,
    sharesOutstanding: 15_000_000_000,
    isDecumulated: false,
    provenanceJson: {},
    ...overrides,
  };
}

describe("2-stage FCF DCF valuation engine", () => {
  it("computes 5-year DCF, net cash equity bridge, upside, margin of safety, and sensitivity", () => {
    const result = computeDcfValuation({
      baseRevenueM: 1000,
      revenueGrowthPct: 10,
      fcfMarginPct: 20,
      discountRatePct: 10,
      terminalGrowthPct: 2.5,
      projectionYears: 5,
      totalLiquidityM: 300,
      totalDebtM: 100,
      sharesOutstandingM: 100,
      currentPrice: 25,
    });

    assert.equal(result.valid, true);
    if (!result.valid) return;

    assert.equal(result.projections.length, 5);
    // When g == r == 10%, each year's PV(FCF) = baseRevenue * margin = 200M
    assert.ok(Math.abs(result.sumPvFcfM - 1000) < 1e-6);

    const year5Fcf = 1000 * Math.pow(1.1, 5) * 0.2;
    const expectedTv = (year5Fcf * 1.025) / (0.1 - 0.025);
    const expectedPvTv = expectedTv / Math.pow(1.1, 5);
    assert.ok(Math.abs(result.terminalValueM - expectedTv) < 1e-6);
    assert.ok(Math.abs(result.pvTerminalValueM - expectedPvTv) < 1e-6);

    const expectedEv = 1000 + expectedPvTv;
    assert.ok(Math.abs(result.enterpriseValueM - expectedEv) < 1e-6);
    assert.equal(result.netCashM, 200);
    assert.ok(Math.abs(result.equityValueM - (expectedEv + 200)) < 1e-6);

    const expectedPerShare = (expectedEv + 200) / 100;
    assert.ok(Math.abs(result.intrinsicValuePerShare - expectedPerShare) < 1e-6);
    assert.ok(result.upsidePct !== null && result.upsidePct > 0);
    assert.ok(
      result.marginOfSafetyPct !== null && result.marginOfSafetyPct > 0,
    );

    assert.deepEqual(result.sensitivity.discountRates, [9, 10, 11]);
    assert.deepEqual(result.sensitivity.growthRates, [7, 10, 13]);
    assert.ok(
      Math.abs(result.sensitivity.cells[1][1]! - expectedPerShare) < 1e-6,
    );
    // Higher discount rate lowers value; higher growth increases value
    assert.ok(result.sensitivity.cells[0][1]! > result.sensitivity.cells[2][1]!);
    assert.ok(result.sensitivity.cells[1][2]! > result.sensitivity.cells[1][0]!);
  });

  it("supports 10-year projections, net debt bridge, and negative FCF margin", () => {
    const result10 = computeDcfValuation({
      baseRevenueM: 500,
      revenueGrowthPct: 15,
      fcfMarginPct: -10,
      discountRatePct: 12,
      terminalGrowthPct: 3,
      projectionYears: 10,
      totalLiquidityM: 50,
      totalDebtM: 250,
      sharesOutstandingM: 50,
      currentPrice: 10,
    });

    assert.equal(result10.valid, true);
    if (!result10.valid) return;

    assert.equal(result10.projections.length, 10);
    assert.equal(result10.netCashM, -200);
    assert.ok(result10.intrinsicValuePerShare < 0);
    assert.equal(result10.marginOfSafetyPct, null);
    assert.ok(result10.upsidePct !== null && result10.upsidePct < -100);
  });

  it("rejects invalid revenue, shares, or discount <= terminal growth", () => {
    const badDiscount = computeDcfValuation({
      baseRevenueM: 1000,
      revenueGrowthPct: 10,
      fcfMarginPct: 20,
      discountRatePct: 3,
      terminalGrowthPct: 3,
      projectionYears: 5,
      totalLiquidityM: 100,
      totalDebtM: 0,
      sharesOutstandingM: 100,
      currentPrice: null,
    });
    assert.deepEqual(badDiscount, {
      valid: false,
      error: "discount_le_terminal",
    });

    const badShares = computeDcfValuation({
      baseRevenueM: 1000,
      revenueGrowthPct: 10,
      fcfMarginPct: 20,
      discountRatePct: 10,
      terminalGrowthPct: 2.5,
      projectionYears: 5,
      totalLiquidityM: 100,
      totalDebtM: 0,
      sharesOutstandingM: 0,
      currentPrice: null,
    });
    assert.deepEqual(badShares, { valid: false, error: "invalid_shares" });

    const badRevenue = computeDcfValuation({
      baseRevenueM: 0,
      revenueGrowthPct: 10,
      fcfMarginPct: 20,
      discountRatePct: 10,
      terminalGrowthPct: 2.5,
      projectionYears: 5,
      totalLiquidityM: 100,
      totalDebtM: 0,
      sharesOutstandingM: 100,
      currentPrice: null,
    });
    assert.deepEqual(badRevenue, { valid: false, error: "invalid_revenue" });
  });

  it("builds a company preset from a FullCompanyProfile in native reporting currency", () => {
    const company: CompanyRow = {
      cik: "0000320193",
      ticker: "DEMO",
      allTickers: ["DEMO"],
      name: "Demo Tech Inc.",
      exchange: "NASDAQ",
      sic: "3571",
      sicDescription: "Electronic Computers",
      entityClass: "operating",
      filerCategory: "Large accelerated filer",
      fiscalYearEnd: "0930",
      stateOfIncorporation: "CA",
      reportingCurrency: "EUR",
      isIndexable: true,
      periodsCount: 6,
      lastFilingDate: "2026-01-30",
      updatedAt: new Date("2026-02-01T00:00:00Z"),
    };

    const profile: FullCompanyProfile = {
      company,
      snapshot: null,
      annual: [
        makePeriod({
          periodEnd: "2025-12-31",
          currency: "EUR",
          revenue: 2_000_000_000,
          operatingCashFlow: 450_000_000,
          freeCashFlow: 400_000_000,
          totalLiquidity: 600_000_000,
          totalDebt: 150_000_000,
          sharesOutstanding: 200_000_000,
        }),
        makePeriod({
          periodEnd: "2024-12-31",
          currency: "EUR",
          revenue: 1_000_000_000,
          operatingCashFlow: 200_000_000,
          freeCashFlow: 150_000_000,
          totalLiquidity: 400_000_000,
          totalDebt: 200_000_000,
          sharesOutstanding: 195_000_000,
        }),
      ],
      quarterly: [],
      insiders: [],
      institutions: [],
      filings: [],
      peers: [],
    };

    const preset = buildCalculatorPresetFromProfile(profile);
    assert.equal(preset.ticker, "DEMO");
    assert.equal(preset.currency, "EUR");
    assert.equal(preset.inputs.baseRevenueM, 2000);
    // 100% YoY trailing growth clamped to 40% default cap
    assert.equal(preset.inputs.revenueGrowthPct, 40);
    assert.equal(preset.reference.trailingRevGrowthPct, 100);
    assert.equal(preset.inputs.fcfMarginPct, 20);
    assert.equal(preset.inputs.totalLiquidityM, 600);
    assert.equal(preset.inputs.totalDebtM, 150);
    assert.equal(preset.inputs.sharesOutstandingM, 200);
    assert.equal(preset.health.ocfTtmM, 450);
  });
});
