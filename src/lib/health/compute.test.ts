import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NormalizedPeriod } from "@/lib/sec/xbrl-normalizer";
import { classifyEntity, computeHealthSnapshot } from "./compute";

function makePeriod(
  periodType: "annual" | "quarterly",
  periodEnd: string,
  overrides: Partial<NormalizedPeriod> = {},
): NormalizedPeriod {
  return {
    periodType,
    periodEnd,
    fiscalYear: Number(periodEnd.slice(0, 4)),
    fiscalPeriod: periodType === "annual" ? "FY" : null,
    currency: "USD",
    revenue: 10_000_000,
    grossProfit: 5_000_000,
    operatingIncome: -5_000_000,
    netIncome: -5_000_000,
    cashAndEquivalents: 30_000_000,
    shortTermInvestments: null,
    totalLiquidity: 30_000_000,
    operatingCashFlow: -15_000_000,
    capex: 1_000_000,
    freeCashFlow: -16_000_000,
    totalDebt: 5_000_000,
    sharesOutstanding: 100_000_000,
    isDecumulated: false,
    provenanceJson: {},
    ...overrides,
  };
}

describe("computeHealthSnapshot", () => {
  it("computes critical cash runway and heavy dilution accurately", () => {
    const annual = [
      makePeriod("annual", "2025-12-31", {
        totalLiquidity: 20_000_000,
        operatingCashFlow: -60_000_000,
        sharesOutstanding: 140_000_000,
      }),
      makePeriod("annual", "2024-12-31", {
        totalLiquidity: 45_000_000,
        operatingCashFlow: -45_000_000,
        sharesOutstanding: 100_000_000,
      }),
    ];

    const res = computeHealthSnapshot({
      cik: "0001838359",
      ticker: "TEST",
      name: "Test SmallCap Inc",
      sic: "7371",
      taxonomies: ["us-gaap"],
      forms: ["10-K", "10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual,
      quarterly: [],
      offeringFilings12m: 2,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 2,
      insiderNetBuy90dUsd: -50_000,
      topInstitutionalCount: 12,
    });

    assert.equal(res.entityClass, "operating");
    assert.equal(res.isIndexable, true);
    assert.equal(res.verdict, "critical");
    assert.equal(Math.round(res.cashRunwayMonths!), 4); // 20M / (60M/12) = 4.0 mo
    assert.equal(Math.round(res.shareDilution1yPct!), 40);
    assert.ok(res.warningsJson.some((w) => w.code === "runway_critical"));
    assert.ok(res.warningsJson.some((w) => w.code === "heavy_dilution"));
    assert.ok(res.warningsJson.some((w) => w.code === "offering_filings_active"));
  });

  it("flags reverse splits instead of calling them share buybacks", () => {
    const quarterly = [
      makePeriod("quarterly", "2026-09-30", { sharesOutstanding: 10_000_000 }),
      makePeriod("quarterly", "2026-06-30", { sharesOutstanding: 100_000_000 }),
      makePeriod("quarterly", "2026-03-31", { sharesOutstanding: 100_000_000 }),
      makePeriod("quarterly", "2025-12-31", { sharesOutstanding: 90_000_000 }),
    ];

    const res = computeHealthSnapshot({
      cik: "0000000001",
      ticker: "RSPL",
      name: "Reverse Split Corp",
      sic: "2834",
      taxonomies: ["us-gaap"],
      forms: ["10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [],
      quarterly,
      offeringFilings12m: 1,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });

    assert.equal(res.entityClass, "biotech");
    assert.equal(res.possibleReverseSplit, true);
    assert.ok(res.warningsJson.some((w) => w.code === "possible_reverse_split"));
  });

  it("excludes SPACs from indexing and marks financial banks appropriately", () => {
    assert.equal(classifyEntity("6770", ["us-gaap"], ["10-K"]), "spac");
    assert.equal(classifyEntity("6022", ["us-gaap"], ["10-K"]), "financial");
    assert.equal(classifyEntity("2834", ["ifrs-full"], ["20-F"]), "biotech");
    assert.equal(classifyEntity("7371", ["ifrs-full"], ["20-F"]), "foreign");

    const spacRes = computeHealthSnapshot({
      cik: "0000000002",
      ticker: "SPAC",
      name: "Blank Check Corp",
      sic: "6770",
      taxonomies: ["spac", "us-gaap"],
      forms: ["10-K"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [makePeriod("annual", "2025-12-31"), makePeriod("annual", "2024-12-31")],
      quarterly: [],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });

    assert.equal(spacRes.isIndexable, false);
    assert.equal(spacRes.verdict, "excluded");
    assert.equal(spacRes.cashRunwayMonths, null);
  });

  it("computes net-cash-positive liquidity ratios, newer 8-K metadata, and recent reverse-split flags", () => {
    const quarterly = [
      makePeriod("quarterly", "2026-07-26", {
        revenue: 65_000_000_000,
        netIncome: 38_000_000_000,
        cashAndEquivalents: 22_440_000_000,
        shortTermInvestments: 34_140_000_000,
        totalLiquidity: 56_580_000_000,
        operatingCashFlow: 25_000_000_000,
        freeCashFlow: 23_000_000_000,
        totalDebt: 33_370_000_000,
        sharesOutstanding: 24_300_000_000,
        provenanceJson: {
          revenue: {
            tag: "Revenues",
            taxonomy: "us-gaap",
            accn: "0001045810-26-000075",
            form: "10-Q",
            filed: "2026-08-26",
            end: "2026-07-26",
            val: 65_000_000_000,
            unit: "USD",
          },
          totalLiquidity: {
            tag: "CashAndCashEquivalentsAtCarryingValue",
            taxonomy: "us-gaap",
            accn: "0001045810-26-000075",
            form: "10-Q",
            filed: "2026-08-26",
            end: "2026-07-26",
            val: 22_440_000_000,
            unit: "USD",
          },
        },
      }),
    ];

    const res = computeHealthSnapshot({
      cik: "0001045810",
      ticker: "NVDA",
      name: "NVIDIA CORP",
      sic: "3674",
      taxonomies: ["us-gaap"],
      forms: ["10-K", "10-Q", "8-K"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [],
      quarterly,
      detectedSplits: [
        { cutoffFiled: "2021-08-20", ratio: 4, observations: 15 },
        { cutoffFiled: "2024-08-28", ratio: 10, observations: 15 },
      ],
      latestEarnings8k: {
        filingDate: "2026-11-17",
        accn: "0001045810-26-000088",
        primaryDocument: "nvda-20261117.htm",
      },
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 10,
      insiderNetBuy90dUsd: -50_000_000,
      topInstitutionalCount: 30,
    });

    assert.ok(Math.abs((res.debtToCashRatio ?? 0) - 33_370 / 56_580) < 0.001);
    assert.ok((res.netCashUsd ?? 0) > 23_000_000_000);
    assert.ok(res.warningsJson.some((w) => w.code === "net_cash_surplus"));
    assert.equal(res.summaryDataJson.latestLiquidityIncludesShortTermInv, true);
    assert.equal(res.summaryDataJson.latestCashNative, 22_440_000_000);
    assert.equal(res.summaryDataJson.latestShortTermInvestmentsNative, 34_140_000_000);
    assert.equal(res.summaryDataJson.latestDebtNative, 33_370_000_000);
    assert.equal(res.summaryDataJson.newerEarnings8kDate, "2026-11-17");
    assert.equal(res.summaryDataJson.latestPeriodForm, "10-Q");

    // Reverse split detected via split events (within 24 months) vs stale (>24 months)
    const recentRev = computeHealthSnapshot({
      cik: "0001830214",
      ticker: "DNA",
      name: "Ginkgo",
      sic: "2836",
      taxonomies: ["us-gaap"],
      forms: ["10-K", "10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [makePeriod("annual", "2025-12-31", { sharesOutstanding: 52_000_000 })],
      quarterly: [],
      detectedSplits: [{ cutoffFiled: "2024-11-12", ratio: 0.025, observations: 15 }],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(recentRev.possibleReverseSplit, true);

    const oldRev = computeHealthSnapshot({
      cik: "0000040545",
      ticker: "GE",
      name: "GE",
      sic: "3724",
      taxonomies: ["us-gaap"],
      forms: ["10-K", "10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [makePeriod("annual", "2025-12-31", { sharesOutstanding: 1_050_000_000 })],
      quarterly: [],
      detectedSplits: [{ cutoffFiled: "2021-10-26", ratio: 0.125, observations: 15 }],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(oldRev.possibleReverseSplit, false);
  });
});
