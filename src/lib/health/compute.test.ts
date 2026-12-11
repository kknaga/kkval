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

  it("enforces stale-quarter TTM guard, gapped-quarter guard, unknown debt null netCash, pre-IPO shell guard, and overdraft clamp", () => {
    assert.equal(classifyEntity("3674", ["ifrs-full"], ["6-K"]), "foreign");
    assert.equal(classifyEntity("6722", ["us-gaap"], ["10-K"]), "financial");

    // 1. Stale quarters older than latest annual + unknown debt + negative liquidity + pre-IPO 1-share baseline
    const res = computeHealthSnapshot({
      cik: "0001999999",
      ticker: "EDGE",
      name: "Edge Case Corp",
      sic: "7372",
      taxonomies: ["us-gaap"],
      forms: ["10-K", "10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", {
          revenue: 500_000_000,
          operatingCashFlow: -40_000_000,
          freeCashFlow: -45_000_000,
          totalLiquidity: -2_000_000,
          totalDebt: null,
          sharesOutstanding: 120_000_000,
        }),
        makePeriod("annual", "2024-12-31", {
          revenue: 400_000_000,
          operatingCashFlow: -30_000_000,
          totalDebt: null,
          sharesOutstanding: 1,
        }),
      ],
      quarterly: [
        makePeriod("quarterly", "2025-06-30", { revenue: 10_000_000, operatingCashFlow: -1_000_000, totalDebt: null }),
        makePeriod("quarterly", "2025-03-31", { revenue: 10_000_000, operatingCashFlow: -1_000_000, totalDebt: null }),
        makePeriod("quarterly", "2024-12-31", { revenue: 10_000_000, operatingCashFlow: -1_000_000, totalDebt: null }),
        makePeriod("quarterly", "2024-09-30", { revenue: 10_000_000, operatingCashFlow: -1_000_000, totalDebt: null }),
      ],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });

    assert.equal(res.revenueTtmUsd, 500_000_000);
    assert.equal(res.cashRunwayMonths, 0);
    assert.equal(res.netCashUsd, null);
    assert.equal(res.shareDilution1yPct, null);

    // 2. Gapped 4 quarters (>330d span) fall back to annual; unknown FX rate returns null USD
    const gapped = computeHealthSnapshot({
      cik: "0001999998",
      ticker: "GAP",
      name: "Gapped Corp",
      sic: "7372",
      taxonomies: ["ifrs-full"],
      forms: ["20-F"],
      currency: "XYZ",
      fxRatePerUsd: null,
      annual: [
        makePeriod("annual", "2025-12-31", {
          currency: "XYZ",
          revenue: 900_000_000,
          totalLiquidity: 200_000_000,
          totalDebt: 50_000_000,
        }),
      ],
      quarterly: [
        makePeriod("quarterly", "2026-09-30", { currency: "XYZ", revenue: 100_000_000 }),
        makePeriod("quarterly", "2026-06-30", { currency: "XYZ", revenue: 100_000_000 }),
        makePeriod("quarterly", "2025-06-30", { currency: "XYZ", revenue: 100_000_000 }),
        makePeriod("quarterly", "2025-03-31", { currency: "XYZ", revenue: 100_000_000 }),
      ],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(gapped.entityClass, "foreign");
    assert.equal(gapped.revenueTtmNative, 900_000_000);
    assert.equal(gapped.revenueTtmUsd, null);
    assert.equal(gapped.totalLiquidityUsd, null);
    assert.equal(gapped.netCashUsd, null);

    // 3. Stale >24m share drop + 1000x unit-typo drop must NOT flag possibleReverseSplit;
    //    pre-IPO 10,000 -> 24M shell and 90,911 -> 91.6M 1000x typo return null dilution
    const staleAndArtifact = computeHealthSnapshot({
      cik: "0001999997",
      ticker: "STALE",
      name: "Stale Split & Shell",
      sic: "7372",
      taxonomies: ["us-gaap"],
      forms: ["10-K"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", { sharesOutstanding: 24_180_472 }),
        makePeriod("annual", "2024-12-31", { sharesOutstanding: 10_000 }),
        makePeriod("annual", "2022-12-31", { sharesOutstanding: 24_000_000 }),
        makePeriod("annual", "2021-12-31", { sharesOutstanding: 240_000_000 }),
      ],
      quarterly: [],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(staleAndArtifact.possibleReverseSplit, false);
    assert.equal(staleAndArtifact.shareDilution1yPct, null);

    const scalingTypo = computeHealthSnapshot({
      cik: "0001999996",
      ticker: "UNIT",
      name: "Unit Typo Corp",
      sic: "7372",
      taxonomies: ["ifrs-full"],
      forms: ["40-F"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", { sharesOutstanding: 91_616_438 }),
        makePeriod("annual", "2024-12-31", { sharesOutstanding: 90_911 }),
        makePeriod("annual", "2023-12-31", { sharesOutstanding: 91_000_000_000 }),
      ],
      quarterly: [],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(scalingTypo.possibleReverseSplit, false);
    assert.equal(scalingTypo.shareDilution1yPct, null);

    // 3b. Downward 1000x unit-scaling typo (CPK-like: 23.65B -> 24.45M) must NOT flag reverse split or -99.9% buyback;
    //     whereas a true 1:10000 reverse split (BOTY-like: 5.36B -> 556k) MUST flag possibleReverseSplit = true
    const cpkDownwardTypo = computeHealthSnapshot({
      cik: "0000019745",
      ticker: "CPK",
      name: "Chesapeake Utilities",
      sic: "4923",
      taxonomies: ["us-gaap"],
      forms: ["10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", { sharesOutstanding: 23_389_000 }),
        makePeriod("annual", "2024-12-31", { sharesOutstanding: 22_469_000 }),
      ],
      quarterly: [
        makePeriod("quarterly", "2026-09-30", { sharesOutstanding: 24_448_944 }),
        makePeriod("quarterly", "2025-12-31", { sharesOutstanding: 23_389_000 }),
        makePeriod("quarterly", "2025-09-30", { sharesOutstanding: 23_650_684_000 }),
      ],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(cpkDownwardTypo.possibleReverseSplit, false);
    assert.equal(cpkDownwardTypo.shareDilution1yPct, null);

    const botyReverseSplit = computeHealthSnapshot({
      cik: "0001789999",
      ticker: "BOTY",
      name: "Microcap Corp",
      sic: "7990",
      taxonomies: ["us-gaap"],
      forms: ["10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", { sharesOutstanding: 555_936 }),
      ],
      quarterly: [
        makePeriod("quarterly", "2026-09-30", { sharesOutstanding: 2_112_936 }),
        makePeriod("quarterly", "2025-12-31", { sharesOutstanding: 555_936 }),
        makePeriod("quarterly", "2025-09-30", { sharesOutstanding: 5_361_510_636 }),
      ],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(botyReverseSplit.possibleReverseSplit, true);

    // 4. 1-period sawtooth spike (55M -> 106.8M -> 54.7M) must NOT flag possibleReverseSplit;
    //    cross-tag ADS jump (66.8M -> 11.5B) returns null dilution; micro-revenue hides margin/growth;
    //    stale pre-2024 company returns isIndexable = false
    const sawtoothAndAds = computeHealthSnapshot({
      cik: "0001999995",
      ticker: "SAWT",
      name: "Sawtooth Corp",
      sic: "7372",
      taxonomies: ["us-gaap"],
      forms: ["10-Q"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2025-12-31", {
          revenue: 500,
          netIncome: -5_000_000,
          operatingIncome: -4_500_000,
          sharesOutstanding: 54_689_434,
          provenanceJson: {
            sharesOutstanding: {
              tag: "CommonStockSharesOutstanding",
              taxonomy: "us-gaap",
              accn: "a4",
              form: "10-K",
              filed: "2026-02-15",
              end: "2025-12-31",
              val: 54_689_434,
              unit: "shares",
            },
          },
        }),
        makePeriod("annual", "2024-12-31", {
          revenue: 100,
          netIncome: -4_000_000,
          sharesOutstanding: null,
        }),
      ],
      quarterly: [
        makePeriod("quarterly", "2026-09-30", {
          revenue: 125,
          netIncome: -1_000_000,
          operatingIncome: -900_000,
          sharesOutstanding: 11_543_296_014,
          provenanceJson: {
            sharesOutstanding: {
              tag: "EntityCommonStockSharesOutstanding",
              taxonomy: "dei",
              accn: "a1",
              form: "20-F",
              filed: "2026-10-31",
              end: "2026-09-30",
              val: 11_543_296_014,
              unit: "shares",
            },
          },
        }),
        makePeriod("quarterly", "2026-06-30", {
          revenue: 125,
          netIncome: -1_000_000,
          operatingIncome: -900_000,
          sharesOutstanding: 55_535_089,
          provenanceJson: {
            sharesOutstanding: {
              tag: "CommonStockSharesOutstanding",
              taxonomy: "us-gaap",
              accn: "a2",
              form: "10-Q",
              filed: "2026-08-01",
              end: "2026-06-30",
              val: 55_535_089,
              unit: "shares",
            },
          },
        }),
        makePeriod("quarterly", "2026-03-31", {
          revenue: 125,
          netIncome: -1_000_000,
          operatingIncome: -900_000,
          sharesOutstanding: 106_793_835,
          provenanceJson: {
            sharesOutstanding: {
              tag: "EntityCommonStockSharesOutstanding",
              taxonomy: "dei",
              accn: "a3",
              form: "10-Q",
              filed: "2026-05-01",
              end: "2026-03-31",
              val: 106_793_835,
              unit: "shares",
            },
          },
        }),
        makePeriod("quarterly", "2025-12-31", {
          revenue: 125,
          netIncome: -1_000_000,
          operatingIncome: -900_000,
          sharesOutstanding: 54_689_434,
          provenanceJson: {
            sharesOutstanding: {
              tag: "CommonStockSharesOutstanding",
              taxonomy: "us-gaap",
              accn: "a4",
              form: "10-K",
              filed: "2026-02-15",
              end: "2025-12-31",
              val: 54_689_434,
              unit: "shares",
            },
          },
        }),
        makePeriod("quarterly", "2025-09-30", {
          sharesOutstanding: 66_853_000,
          provenanceJson: {
            sharesOutstanding: {
              tag: "WeightedAverageShares",
              taxonomy: "ifrs-full",
              accn: "a5",
              form: "20-F",
              filed: "2025-10-31",
              end: "2025-09-30",
              val: 66_853_000,
              unit: "shares",
            },
          },
        }),
      ],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(sawtoothAndAds.possibleReverseSplit, false);
    assert.equal(sawtoothAndAds.shareDilution1yPct, null);
    assert.equal(sawtoothAndAds.netMarginPct, null);
    assert.equal(sawtoothAndAds.operatingMarginPct, null);
    assert.equal(sawtoothAndAds.revenueGrowthYoyPct, null);

    const zombie = computeHealthSnapshot({
      cik: "0001123658",
      ticker: "SNPMF",
      name: "Delisted Co",
      sic: "2911",
      taxonomies: ["ifrs-full"],
      forms: ["20-F"],
      currency: "USD",
      fxRatePerUsd: 1,
      annual: [
        makePeriod("annual", "2022-12-31", { revenue: 496_000_000_000 }),
        makePeriod("annual", "2021-12-31", { revenue: 420_000_000_000 }),
      ],
      quarterly: [],
      offeringFilings12m: 0,
      insiderBuyCount90d: 0,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: null,
      topInstitutionalCount: 0,
    });
    assert.equal(zombie.isIndexable, false);
  });
});
