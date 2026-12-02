import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_PRESET_IDS,
  applyScreenerPreset,
  countActiveScreenerFilters,
  countAdvancedScreenerFilters,
  DEFAULT_SCREENER_FILTERS,
  defaultSortDirForScreener,
  detectMatchingPreset,
  parseScreenerSearchParams,
  serializeScreenerSearchParams,
} from "./screener";

describe("custom screener filter schema and URL codec", () => {
  it("parses empty params to default filters", () => {
    const parsed = parseScreenerSearchParams(new URLSearchParams());
    assert.deepEqual(parsed, DEFAULT_SCREENER_FILTERS);
    assert.equal(countActiveScreenerFilters(parsed), 0);
    assert.equal(detectMatchingPreset(parsed), null);
  });

  it("loads every preset cleanly and round-trips through URL params", () => {
    for (const slug of ALL_PRESET_IDS) {
      const preset = applyScreenerPreset(slug);
      assert.equal(detectMatchingPreset(preset), slug);

      const serialized = serializeScreenerSearchParams(preset);
      const reparsed = parseScreenerSearchParams(serialized);
      assert.deepEqual(reparsed, preset);
      assert.equal(detectMatchingPreset(reparsed), slug);
    }
  });

  it("supports preset param combined with user overrides", () => {
    const parsed = parseScreenerSearchParams({
      preset: "cash-rich-debt-free-small-caps",
      liquidityMinM: "100",
      verdicts: "healthy,watch",
      exchange: "NASDAQ",
      page: "2",
    });

    assert.equal(parsed.cashFlow, "positive");
    assert.equal(parsed.netCashPositive, true);
    assert.equal(parsed.debtCashMax, 0.35);
    assert.equal(parsed.liquidityMinM, 100);
    assert.deepEqual(parsed.verdicts, ["healthy", "watch"]);
    assert.equal(parsed.exchange, "NASDAQ");
    assert.equal(parsed.page, 2);
    assert.equal(detectMatchingPreset(parsed), null);
  });

  it("sanitizes invalid or out-of-range query parameters", () => {
    const parsed = parseScreenerSearchParams({
      preset: "not-a-real-preset",
      verdicts: "healthy,bogus,healthy",
      entityClasses: "biotech,unknown_class",
      exchange: "CRYPTO",
      cashFlow: "invalid",
      runwayMax: "NaN",
      liquidityMinM: "abc",
      sort: "drop_table",
      dir: "sideways",
      page: "-4",
      pageSize: "500",
    });

    assert.deepEqual(parsed.verdicts, ["healthy"]);
    assert.deepEqual(parsed.entityClasses, ["biotech"]);
    assert.equal(parsed.exchange, "");
    assert.equal(parsed.cashFlow, "all");
    assert.equal(parsed.runwayMax, null);
    assert.equal(parsed.liquidityMinM, null);
    assert.equal(parsed.sort, "liquidity");
    assert.equal(parsed.dir, "desc");
    assert.equal(parsed.page, 1);
    assert.equal(parsed.pageSize, 100);
  });

  it("omits default values when serializing and counts active filters accurately", () => {
    const clean = serializeScreenerSearchParams(DEFAULT_SCREENER_FILTERS);
    assert.equal(clean.toString(), "");

    const custom = {
      ...DEFAULT_SCREENER_FILTERS,
      q: "bio",
      verdicts: ["healthy" as const],
      runwayMin: 12,
      netCashPositive: true,
      sort: "runway" as const,
      dir: "asc" as const,
    };
    assert.equal(countActiveScreenerFilters(custom), 4);
    assert.equal(countAdvancedScreenerFilters(custom), 2);
    assert.equal(defaultSortDirForScreener("runway"), "asc");
    assert.equal(defaultSortDirForScreener("liquidity"), "desc");
  });
});
