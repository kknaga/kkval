import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LIMIT,
  DEFAULT_RISK_PRESET,
  MAX_LIMIT,
  parseRiskFeedParams,
  RISK_PRESETS,
  serializeRiskFeedParams,
} from "./spec";

describe("risk-feed spec", () => {
  it("exposes all 6 presets", () => {
    assert.deepEqual(RISK_PRESETS, [
      "dilution_filings",
      "critical_runway",
      "heavy_dilution",
      "biotech_runway",
      "net_cash",
      "buybacks",
    ]);
  });

  it("parses defaults safely for empty or invalid input", () => {
    const parsed = parseRiskFeedParams({
      preset: "not_a_preset",
      entity: "invalid",
      verdict: "nope",
      limit: "-5",
      offset: "-10",
    });
    assert.deepEqual(parsed, {
      preset: DEFAULT_RISK_PRESET,
      entity: "all",
      verdict: "all",
      q: "",
      limit: DEFAULT_LIMIT,
      offset: 0,
    });
  });

  it("clamps limit and cleans query strings", () => {
    const sp = new URLSearchParams({
      preset: "critical_runway",
      entity: "BIOTECH",
      verdict: "CRITICAL",
      q: "  RGTI  ",
      limit: "500",
      offset: "25",
    });
    const parsed = parseRiskFeedParams(sp);
    assert.deepEqual(parsed, {
      preset: "critical_runway",
      entity: "biotech",
      verdict: "critical",
      q: "RGTI",
      limit: MAX_LIMIT,
      offset: 25,
    });
  });

  it("omits default values when serializing", () => {
    assert.equal(
      serializeRiskFeedParams({
        preset: DEFAULT_RISK_PRESET,
        entity: "all",
        verdict: "all",
        q: "",
        limit: DEFAULT_LIMIT,
        offset: 0,
      }),
      "",
    );
    assert.equal(
      serializeRiskFeedParams({
        preset: "heavy_dilution",
        entity: "biotech",
        verdict: "high_risk",
        q: "RXRX",
      }),
      "?preset=heavy_dilution&entity=biotech&verdict=high_risk&q=RXRX",
    );
  });
});
