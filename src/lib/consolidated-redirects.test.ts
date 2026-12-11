import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveConsolidatedRedirect } from "./consolidated-redirects";

describe("consolidated SEO redirects for /screen/[slug]", () => {
  it("redirects default-locale consolidated screener slugs to the homepage Risk Feed", () => {
    assert.equal(
      resolveConsolidatedRedirect("/screen/small-caps-under-12-months-cash"),
      "/?preset=critical_runway&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/screen/highest-share-dilution-small-caps"),
      "/?preset=heavy_dilution&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/screen/cash-rich-debt-free-small-caps"),
      "/?preset=net_cash&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/screen/positive-free-cash-flow-small-caps"),
      "/?preset=net_cash&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/screen/foreign-adrs-financial-health"),
      "/?preset=dilution_filings&entity=foreign&notice=screen-consolidated",
    );
  });

  it("redirects insider-buying preset slug cleanly to /screen", () => {
    assert.equal(
      resolveConsolidatedRedirect("/screen/recent-insider-buying-small-caps"),
      "/screen?notice=screen-consolidated",
    );
  });

  it("preserves non-default locales without trailing slashes in a single hop", () => {
    assert.equal(
      resolveConsolidatedRedirect("/es/screen/highest-share-dilution-small-caps"),
      "/es?preset=heavy_dilution&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/ko/screen/recent-insider-buying-small-caps"),
      "/ko/screen?notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/zh-tw/screen/foreign-adrs-financial-health/"),
      "/zh-tw?preset=dilution_filings&entity=foreign&notice=screen-consolidated",
    );
  });

  it("strips explicit /en prefix in a single hop", () => {
    assert.equal(
      resolveConsolidatedRedirect("/en/screen/cash-rich-debt-free-small-caps"),
      "/?preset=net_cash&notice=screen-consolidated",
    );
    assert.equal(
      resolveConsolidatedRedirect("/en/screen/recent-insider-buying-small-caps/"),
      "/screen?notice=screen-consolidated",
    );
  });

  it("returns null for active routes and unknown slugs", () => {
    assert.equal(resolveConsolidatedRedirect("/screen"), null);
    assert.equal(resolveConsolidatedRedirect("/es/screen"), null);
    assert.equal(resolveConsolidatedRedirect("/screen/non-existent-slug"), null);
    assert.equal(resolveConsolidatedRedirect("/stock/NVDA"), null);
  });
});
