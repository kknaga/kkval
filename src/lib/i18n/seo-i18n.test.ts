import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HealthSummaryData } from "@/db/schema";
import {
  localizePath,
  normalizeLocaleSlug,
  stripLocalePrefix,
  SUPPORTED_LOCALES,
} from "./locales";
import { getMessages, renderHealthSummary } from "./messages";
import {
  canonicalizeComparePair,
  canonicalizeCompareTickers,
  parseCompareSlug,
  parseCompareTickers,
  serializeJsonLd,
} from "../seo";

describe("i18n and SEO routing helpers", () => {
  it("keeps English unprefixed and supports all 7 language paths without ticker collisions", () => {
    assert.equal(SUPPORTED_LOCALES.length, 7);
    assert.equal(localizePath("/stock/KO", "en"), "/stock/KO");
    assert.equal(localizePath("/stock/KO", "ko"), "/ko/stock/KO");
    assert.equal(localizePath("/ko/stock/KO", "de"), "/de/stock/KO");
    assert.equal(localizePath("/zh-tw/screen/small-caps-under-12-months-cash", "en"), "/screen/small-caps-under-12-months-cash");

    assert.deepEqual(stripLocalePrefix("/es/stock/AAPL"), {
      locale: "es",
      pathnameWithoutLocale: "/stock/AAPL",
    });
    assert.equal(normalizeLocaleSlug("ZH_TW"), "zh-tw");
    assert.equal(normalizeLocaleSlug("AAPL"), null);
  });

  it("canonicalizes compare pairs alphabetically and escapes JSON-LD", () => {
    assert.deepEqual(canonicalizeComparePair("msft", "aapl"), {
      a: "AAPL",
      b: "MSFT",
      slug: "AAPL-vs-MSFT",
    });
    assert.deepEqual(parseCompareSlug("NVDA-vs-AMD"), {
      rawA: "NVDA",
      rawB: "AMD",
    });
    assert.equal(parseCompareSlug("AAPL-vs-AAPL"), null);
    assert.equal(serializeJsonLd({ a: "<script>" }), '{"a":"\\u003cscript>"}');

    assert.deepEqual(canonicalizeCompareTickers(["nvda", "amd", "intc"]), {
      tickers: ["AMD", "INTC", "NVDA"],
      slug: "AMD-vs-INTC-vs-NVDA",
    });
    assert.deepEqual(
      canonicalizeCompareTickers(["msft", "aapl"]),
      {
        tickers: ["AAPL", "MSFT"],
        slug: canonicalizeComparePair("msft", "aapl").slug,
      },
    );
    assert.deepEqual(canonicalizeCompareTickers(["a", "b", "c", "d"]), {
      tickers: ["A", "B", "C", "D"],
      slug: "A-vs-B-vs-C-vs-D",
    });
    assert.equal(canonicalizeCompareTickers(["a", "b", "c", "d", "e"]), null);
    assert.equal(canonicalizeCompareTickers(["AAPL", "AAPL"]), null);
    assert.equal(canonicalizeCompareTickers(["AAPL", "bad/ticker"]), null);

    assert.deepEqual(parseCompareTickers("AAPL-vs-MSFT-vs-NVDA"), [
      "AAPL",
      "MSFT",
      "NVDA",
    ]);
    assert.deepEqual(parseCompareTickers("aapl-vs-msft-vs-googl-vs-meta"), [
      "AAPL",
      "MSFT",
      "GOOGL",
      "META",
    ]);
    assert.equal(parseCompareTickers("AAPL"), null);
    assert.equal(parseCompareTickers("AAPL-vs-AAPL-vs-MSFT"), null);
    assert.equal(parseCompareTickers("A-vs-B-vs-C-vs-D-vs-E"), null);
  });

  it("renders deterministic localized summaries across all 7 languages", () => {
    const sample: HealthSummaryData = {
      ticker: "RGTI",
      name: "Rigetti Computing, Inc.",
      entityClass: "operating",
      currency: "USD",
      latestPeriodEnd: "2026-09-30",
      totalLiquidityUsd: 90_000_000,
      totalLiquidityNative: 90_000_000,
      isCashFlowPositive: false,
      cashRunwayMonths: 14.5,
      quarterlyBurnUsd: 18_600_000,
      shareDilution1yPct: 28.4,
      possibleReverseSplit: false,
      debtToCashRatio: 0.25,
      fcfTtmUsd: -75_000_000,
      offeringFilings12m: 2,
      insiderBuyCount90d: 1,
      insiderSellCount90d: 0,
      insiderNetBuy90dUsd: 50_000,
    };

    for (const loc of SUPPORTED_LOCALES) {
      const msg = getMessages(loc.slug);
      assert.ok(msg.nav.screeners.length > 0);
      assert.ok(msg.company.asOfPeriod.includes("{date}"));
      assert.ok(msg.company.cashOnlyNote.length > 0);
      assert.ok(msg.company.cashBreakdown.includes("{cash}"));
      assert.ok(msg.company.debtBreakdown.includes("{debt}"));
      assert.ok(msg.company.newerEarningsBanner.includes("{date}"));
      assert.ok(msg.company.viewSecFiling.length > 0);
      assert.ok(msg.company.splitAdjustedNote.length > 0);
      assert.ok(msg.company.latestXbrlPeriod.length > 0);
      assert.ok(msg.nav.menu.length > 0);
      assert.ok(msg.nav.close.length > 0);
      assert.ok(msg.nav.search.length > 0);
      assert.ok(msg.nav.home.length > 0);
      assert.ok(msg.nav.quickScreeners.length > 0);
      assert.ok(msg.footer.feedback.length > 0);
      assert.ok(msg.screen.filtersAndSort.length > 0);
      assert.ok(msg.screen.showMoreCount.includes("{count}"));
      assert.ok(msg.company.showAllCharts.length > 0);
      assert.ok(msg.company.xbrlTags.length > 0);
      assert.ok(msg.company.showMoreRows.includes("{count}"));
      assert.ok(msg.compare.builderTitle.length > 0);
      assert.ok(msg.compare.leadsCount.includes("{won}"));
      assert.ok(msg.screen.builderTitle.length > 0);
      assert.ok(msg.screen.compareSelected.includes("{count}"));
      assert.ok(msg.screen.pageOf.includes("{page}"));
      assert.ok(msg.compare.builderTitle.length > 0);
      assert.ok(msg.compare.stockSlotLabel.includes("{index}"));
      assert.ok(msg.compare.leadsCount.includes("{won}"));
      assert.ok(msg.screen.builderTitle.length > 0);
      assert.ok(msg.screen.compareSelected.includes("{count}"));
      assert.ok(msg.screen.pageOf.includes("{page}"));
      assert.ok(msg.home.viewAllComparisons.length > 0);
      assert.ok(msg.nav.calculator.length > 0);
      assert.ok(msg.meta.calculatorTitle.length > 0);
      assert.ok(msg.meta.calculatorDescription.length > 0);
      assert.ok(msg.home.calculatorCta.length > 0);
      assert.ok(msg.company.valueInCalculator.includes("{ticker}"));
      assert.ok(msg.calculator.heading.length > 0);
      assert.ok(msg.calculator.loadedBanner.includes("{ticker}"));
      assert.ok(msg.calculator.viewFullStockReport.includes("{ticker}"));
      assert.ok(msg.calculator.insiderSummary90d.includes("{buys}"));

      const summary = renderHealthSummary(sample, loc.slug);
      assert.ok(summary.includes("RGTI"));
      assert.ok(summary.includes("14.5"));

      const cashOnlySummary = renderHealthSummary(
        { ...sample, latestLiquidityIncludesShortTermInv: false },
        "en",
      );
      assert.ok(cashOnlySummary.includes("cash & equivalents"));
      assert.ok(!cashOnlySummary.includes("short-term investments"));
    }
  });

  it("keeps user-facing copy free of source/pipeline jargon across all 7 languages", () => {
    const forbidden = /\b(SEC|EDGAR|XBRL|Form 4|13F|DERA|20-F|40-F|IFRS|US-GAAP)\b/i;

    function walkStrings(obj: unknown, pathPrefix = ""): string[] {
      if (typeof obj === "string") {
        return forbidden.test(obj) ? [`${pathPrefix}: ${obj}`] : [];
      }
      if (obj && typeof obj === "object") {
        return Object.entries(obj).flatMap(([k, v]) =>
          walkStrings(v, pathPrefix ? `${pathPrefix}.${k}` : k),
        );
      }
      return [];
    }

    for (const loc of SUPPORTED_LOCALES) {
      const msg = getMessages(loc.slug);
      const hits = walkStrings(msg, loc.slug);
      assert.deepEqual(hits, [], `Unexpected source jargon in ${loc.slug}`);
    }
  });
});
