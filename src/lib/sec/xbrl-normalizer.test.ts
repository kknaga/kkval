import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SecCompanyFactsJson } from "./client";
import { normalizeCompanyFacts } from "./xbrl-normalizer";

describe("normalizeCompanyFacts", () => {
  it("deduplicates comparative spans by latest filed date and de-cumulates YTD cash flows", () => {
    const fixture: SecCompanyFactsJson = {
      cik: 1838359,
      facts: {
        "us-gaap": {
          RevenueFromContractWithCustomerExcludingAssessedTax: {
            units: {
              USD: [
                {
                  start: "2025-01-01",
                  end: "2025-03-31",
                  val: 2_000_000,
                  accn: "0001-25-001",
                  form: "10-Q",
                  filed: "2025-05-10",
                },
                {
                  start: "2025-04-01",
                  end: "2025-06-30",
                  val: 2_500_000,
                  accn: "0001-25-002",
                  form: "10-Q",
                  filed: "2025-08-10",
                },
                {
                  start: "2025-07-01",
                  end: "2025-09-30",
                  val: 3_000_000,
                  accn: "0001-25-003",
                  form: "10-Q",
                  filed: "2025-11-10",
                },
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 11_500_000,
                  accn: "0001-26-004",
                  form: "10-K",
                  filed: "2026-03-01",
                },
              ],
            },
          },
          NetCashProvidedByUsedInOperatingActivities: {
            units: {
              USD: [
                // Q1 3M
                {
                  start: "2025-01-01",
                  end: "2025-03-31",
                  val: -10_000_000,
                  accn: "0001-25-001",
                  form: "10-Q",
                  filed: "2025-05-10",
                },
                // Duplicate comparative Q1 reported later (restated) -> should win!
                {
                  start: "2025-01-01",
                  end: "2025-03-31",
                  val: -11_000_000,
                  accn: "0001-26-001",
                  form: "10-Q",
                  filed: "2026-05-10",
                },
                // Q2 YTD 6M
                {
                  start: "2025-01-01",
                  end: "2025-06-30",
                  val: -25_000_000,
                  accn: "0001-25-002",
                  form: "10-Q",
                  filed: "2025-08-10",
                },
                // Q3 YTD 9M
                {
                  start: "2025-01-01",
                  end: "2025-09-30",
                  val: -40_000_000,
                  accn: "0001-25-003",
                  form: "10-Q",
                  filed: "2025-11-10",
                },
                // FY 12M
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: -60_000_000,
                  accn: "0001-26-004",
                  form: "10-K",
                  filed: "2026-03-01",
                },
              ],
            },
          },
          PaymentsToAcquirePropertyPlantAndEquipment: {
            units: {
              USD: [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 4_000_000,
                  accn: "0001-26-004",
                  form: "10-K",
                  filed: "2026-03-01",
                },
              ],
            },
          },
          CashAndCashEquivalentsAtCarryingValue: {
            units: {
              USD: [
                {
                  end: "2025-12-31",
                  val: 30_000_000,
                  accn: "0001-26-004",
                  form: "10-K",
                  filed: "2026-03-01",
                },
              ],
            },
          },
          MarketableSecuritiesCurrent: {
            units: {
              USD: [
                {
                  end: "2025-12-31",
                  val: 50_000_000,
                  accn: "0001-26-004",
                  form: "10-K",
                  filed: "2026-03-01",
                },
              ],
            },
          },
        },
      },
    };

    const res = normalizeCompanyFacts(fixture);
    assert.equal(res.currency, "USD");
    assert.equal(res.annual.length, 1);
    const fy = res.annual[0];
    assert.equal(fy.periodEnd, "2025-12-31");
    assert.equal(fy.operatingCashFlow, -60_000_000);
    assert.equal(fy.capex, 4_000_000);
    assert.equal(fy.freeCashFlow, -64_000_000);
    assert.equal(fy.totalLiquidity, 80_000_000);

    const qByEnd = new Map(res.quarterly.map((q) => [q.periodEnd, q]));
    assert.equal(qByEnd.get("2025-03-31")?.operatingCashFlow, -11_000_000);
    assert.equal(qByEnd.get("2025-06-30")?.operatingCashFlow, -14_000_000); // -25M - (-11M)
    assert.equal(qByEnd.get("2025-09-30")?.operatingCashFlow, -15_000_000); // -40M - (-25M)
    assert.equal(qByEnd.get("2025-12-31")?.operatingCashFlow, -20_000_000); // -60M - (-40M)
    assert.equal(qByEnd.get("2025-12-31")?.isDecumulated, true);
  });

  it("preserves non-USD reporting currency for IFRS foreign issuers", () => {
    const ifrsFixture: SecCompanyFactsJson = {
      cik: 353278,
      facts: {
        "ifrs-full": {
          Revenue: {
            units: {
              DKK: [
                {
                  start: "2025-01-01",
                  end: "2025-12-31",
                  val: 290_000_000_000,
                  accn: "0002-26-001",
                  form: "20-F",
                  filed: "2026-02-05",
                },
              ],
            },
          },
          CashAndCashEquivalents: {
            units: {
              DKK: [
                {
                  end: "2025-12-31",
                  val: 40_000_000_000,
                  accn: "0002-26-001",
                  form: "20-F",
                  filed: "2026-02-05",
                },
              ],
            },
          },
        },
      },
    };

    const res = normalizeCompanyFacts(ifrsFixture);
    assert.equal(res.currency, "DKK");
    assert.equal(res.annual[0]?.revenue, 290_000_000_000);
    assert.equal(res.annual[0]?.totalLiquidity, 40_000_000_000);
  });

  it("includes DebtSecuritiesCurrent, prefers combined liquidity over partial ST tags, and keeps current debt out of noncurrent", () => {
    const nvdaLikeFixture: SecCompanyFactsJson = {
      cik: 1045810,
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                {
                  start: "2025-01-27",
                  end: "2026-01-25",
                  val: 215_938_000_000,
                  accn: "0001045810-26-000021",
                  form: "10-K",
                  filed: "2026-02-25",
                },
                {
                  start: "2026-04-27",
                  end: "2026-07-26",
                  val: 65_000_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
          CashAndCashEquivalentsAtCarryingValue: {
            units: {
              USD: [
                {
                  end: "2026-01-25",
                  val: 10_610_000_000,
                  accn: "0001045810-26-000021",
                  form: "10-K",
                  filed: "2026-02-25",
                },
                {
                  end: "2026-07-26",
                  val: 22_440_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
          DebtSecuritiesCurrent: {
            units: {
              USD: [
                {
                  end: "2026-01-25",
                  val: 39_060_000_000,
                  accn: "0001045810-26-000052",
                  form: "10-Q",
                  filed: "2026-05-20",
                },
                {
                  end: "2026-07-26",
                  val: 34_140_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
          LongTermDebtNoncurrent: {
            units: {
              USD: [
                {
                  end: "2026-07-26",
                  val: 32_370_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
          LongTermDebtAndCapitalLeaseObligationsCurrent: {
            units: {
              USD: [
                {
                  end: "2026-07-26",
                  val: 1_000_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
          DebtCurrent: {
            units: {
              USD: [
                {
                  end: "2026-07-26",
                  val: 1_000_000_000,
                  accn: "0001045810-26-000075",
                  form: "10-Q",
                  filed: "2026-08-26",
                },
              ],
            },
          },
        },
      },
    };

    const res = normalizeCompanyFacts(nvdaLikeFixture);
    assert.equal(res.annual[0]?.cashAndEquivalents, 10_610_000_000);
    assert.equal(res.annual[0]?.shortTermInvestments, 39_060_000_000);
    assert.equal(res.annual[0]?.totalLiquidity, 49_670_000_000);

    assert.equal(res.quarterly[0]?.cashAndEquivalents, 22_440_000_000);
    assert.equal(res.quarterly[0]?.shortTermInvestments, 34_140_000_000);
    assert.equal(res.quarterly[0]?.totalLiquidity, 56_580_000_000);
    assert.equal(res.quarterly[0]?.totalDebt, 33_370_000_000);

    const combinedLiquidityFixture: SecCompanyFactsJson = {
      cik: 21344,
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                {
                  start: "2026-01-01",
                  end: "2026-09-30",
                  val: 10_000_000_000,
                  accn: "0001-26-001",
                  form: "10-Q",
                  filed: "2026-10-25",
                },
              ],
            },
          },
          CashAndCashEquivalentsAtCarryingValue: {
            units: {
              USD: [
                {
                  end: "2026-09-30",
                  val: 10_550_000_000,
                  accn: "0001-26-001",
                  form: "10-Q",
                  filed: "2026-10-25",
                },
              ],
            },
          },
          OtherShortTermInvestments: {
            units: {
              USD: [
                {
                  end: "2026-09-30",
                  val: 230_000_000,
                  accn: "0001-26-001",
                  form: "10-Q",
                  filed: "2026-10-25",
                },
              ],
            },
          },
          CashCashEquivalentsAndShortTermInvestments: {
            units: {
              USD: [
                {
                  end: "2026-09-30",
                  val: 13_690_000_000,
                  accn: "0001-26-001",
                  form: "10-Q",
                  filed: "2026-10-25",
                },
              ],
            },
          },
        },
      },
    };

    const koRes = normalizeCompanyFacts(combinedLiquidityFixture);
    assert.equal(koRes.quarterly[0]?.totalLiquidity, 13_690_000_000);
    assert.equal(koRes.quarterly[0]?.shortTermInvestments, 3_140_000_000);
  });

  it("adjusts pre-split share counts cumulatively, handles reverse splits, ignores 1000x unit typos, and prioritizes instant shares", () => {
    const splitFixture: SecCompanyFactsJson = {
      cik: 1045810,
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                { start: "2020-01-27", end: "2021-01-31", val: 16_000_000_000, accn: "a1", form: "10-K", filed: "2021-02-26" },
                { start: "2021-02-01", end: "2022-01-30", val: 26_000_000_000, accn: "a2", form: "10-K", filed: "2022-03-18" },
                { start: "2022-01-31", end: "2023-01-29", val: 27_000_000_000, accn: "a3", form: "10-K", filed: "2023-02-24" },
                { start: "2023-01-30", end: "2024-01-28", val: 60_000_000_000, accn: "a4", form: "10-K", filed: "2024-02-21" },
                { start: "2024-01-29", end: "2025-01-26", val: 130_000_000_000, accn: "a5", form: "10-K", filed: "2025-02-26" },
              ],
            },
          },
          CommonStockSharesOutstanding: {
            units: {
              shares: [
                // 2021 pre-4:1 and pre-10:1
                { end: "2021-01-31", val: 620_000_000, accn: "a1", form: "10-K", filed: "2021-02-26" },
                // Restated after 4:1 split in 2022 10-K
                { end: "2021-01-31", val: 2_479_000_000, accn: "a2", form: "10-K", filed: "2022-03-18" },
                // 2022 & 2023 pre-10:1
                { end: "2022-01-30", val: 2_506_000_000, accn: "a3", form: "10-K", filed: "2023-02-24" },
                { end: "2023-01-29", val: 2_466_000_000, accn: "a4", form: "10-K", filed: "2024-02-21" },
                // 2024 pre-10:1 then restated post-10:1 in 2025 10-K
                { end: "2024-01-28", val: 2_464_000_000, accn: "a4", form: "10-K", filed: "2024-02-21" },
                { end: "2024-01-28", val: 24_643_000_000, accn: "a5", form: "10-K", filed: "2025-02-26" },
                { end: "2025-01-26", val: 24_477_000_000, accn: "a5", form: "10-K", filed: "2025-02-26" },
              ],
            },
          },
          WeightedAverageNumberOfDilutedSharesOutstanding: {
            units: {
              shares: [
                // Comparative restatement for 10:1 split + 1000x unit-typo on ancient span
                { start: "2010-01-01", end: "2010-12-31", val: 500_000, accn: "old1", form: "10-K", filed: "2011-03-01" },
                { start: "2010-01-01", end: "2010-12-31", val: 500_000_000, accn: "old2", form: "10-K", filed: "2012-03-01" },
                { start: "2023-01-30", end: "2024-01-28", val: 2_494_000_000, accn: "a4", form: "10-K", filed: "2024-02-21" },
                { start: "2023-01-30", end: "2024-01-28", val: 24_940_000_000, accn: "a5", form: "10-K", filed: "2025-02-26" },
                // Filed later in 10-K, should NOT override instant CommonStockSharesOutstanding
                { start: "2024-01-29", end: "2025-01-26", val: 24_804_000_000, accn: "a6", form: "10-K", filed: "2026-02-25" },
              ],
            },
          },
        },
      },
    };

    const res = normalizeCompanyFacts(splitFixture);
    // 1000x typo ignored; 4x and 10x splits detected
    assert.equal(res.detectedSplits.length, 2);
    assert.equal(res.detectedSplits[0].ratio, 4);
    assert.equal(res.detectedSplits[1].ratio, 10);

    const byEnd = new Map(res.annual.map((p) => [p.periodEnd, p]));
    // 2025 kept instant CommonStockSharesOutstanding (24.477B) instead of 2026-filed diluted avg (24.804B)
    assert.equal(byEnd.get("2025-01-26")?.sharesOutstanding, 24_477_000_000);
    // 2024 restated directly in 2025 10-K -> no adjustment needed
    assert.equal(byEnd.get("2024-01-28")?.sharesOutstanding, 24_643_000_000);
    // 2023 adjusted by 10x
    assert.equal(byEnd.get("2023-01-29")?.sharesOutstanding, 24_660_000_000);
    assert.equal(byEnd.get("2023-01-29")?.provenanceJson.sharesOutstanding?.splitAdjustedFactor, 10);
    // 2022 adjusted by 10x
    assert.equal(byEnd.get("2022-01-30")?.sharesOutstanding, 25_060_000_000);
    // 2021 latest filed in 2022 (post-4:1, pre-10:1) adjusted by 10x
    assert.equal(byEnd.get("2021-01-31")?.sharesOutstanding, 24_790_000_000);

    // Reverse split (1:40) fixture
    const reverseSplitFixture: SecCompanyFactsJson = {
      cik: 1830214,
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                { start: "2023-01-01", end: "2023-12-31", val: 250_000_000, accn: "r1", form: "10-K", filed: "2024-02-28" },
                { start: "2024-01-01", end: "2024-12-31", val: 220_000_000, accn: "r2", form: "10-K", filed: "2025-02-26" },
              ],
            },
          },
          CommonStockSharesOutstanding: {
            units: {
              shares: [
                { end: "2023-12-31", val: 2_000_000_000, accn: "r1", form: "10-K", filed: "2024-02-28" },
                { end: "2023-12-31", val: 50_000_000, accn: "r2", form: "10-Q", filed: "2024-11-12" },
                { end: "2024-12-31", val: 52_000_000, accn: "r3", form: "10-K", filed: "2025-02-26" },
              ],
            },
          },
        },
      },
    };
    const revRes = normalizeCompanyFacts(reverseSplitFixture);
    assert.equal(revRes.detectedSplits.length, 1);
    assert.equal(revRes.detectedSplits[0].ratio, 0.025);
  });
});
