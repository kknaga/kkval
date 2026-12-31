import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSearchIndex } from "@/lib/search-engine";
import { rankTickerMatches } from "@/lib/sec/ticker-directory";

const COMPANIES = [
  { ticker: "ORLY", name: "O'Reilly Automotive, Inc.", exchange: "NASDAQ" },
  { ticker: "MCD", name: "McDonald's Corporation", exchange: "NYSE" },
  { ticker: "LOW", name: "Lowe's Companies, Inc.", exchange: "NYSE" },
  { ticker: "T", name: "AT&T Inc.", exchange: "NYSE" },
  { ticker: "SPGI", name: "S&P Global Inc.", exchange: "NYSE" },
  { ticker: "BRK-B", name: "Berkshire Hathaway Inc.", exchange: "NYSE" },
  { ticker: "NVDA", name: "NVIDIA Corp", exchange: "NASDAQ" },
  { ticker: "MSFT", name: "Microsoft Corp", exchange: "NASDAQ" },
];

describe("kkval forgiving search engine", () => {
  it("matches apostrophes, symbols, compact tickers, and typos in rankTickerMatches", () => {
    for (const q of ["oreilly", "o reilly", "o'reilly"]) {
      assert.equal(rankTickerMatches(COMPANIES, q)[0]?.ticker, "ORLY", q);
    }
    assert.equal(rankTickerMatches(COMPANIES, "mcdonalds")[0]?.ticker, "MCD");
    assert.equal(rankTickerMatches(COMPANIES, "lowes")[0]?.ticker, "LOW");
    assert.equal(rankTickerMatches(COMPANIES, "att")[0]?.ticker, "T");
    assert.equal(rankTickerMatches(COMPANIES, "sp global")[0]?.ticker, "SPGI");
    assert.equal(rankTickerMatches(COMPANIES, "brkb")[0]?.ticker, "BRK-B");
    assert.equal(rankTickerMatches(COMPANIES, "nvdia")[0]?.ticker, "NVDA");
    assert.equal(rankTickerMatches(COMPANIES, "microsft")[0]?.ticker, "MSFT");
    assert.equal(rankTickerMatches(COMPANIES, "berkshre")[0]?.ticker, "BRK-B");
  });

  it("scores exact > prefix > fuzzy cleanly in createSearchIndex", () => {
    const idx = createSearchIndex(COMPANIES, {
      fields: [
        { name: "ticker", get: (c) => c.ticker, weight: 3 },
        { name: "name", get: (c) => c.name, weight: 2.2 },
      ],
    });
    assert.equal(idx.searchItems("BRK.B")[0]?.ticker, "BRK-B");
    assert.equal(idx.searchItems("mcdonlds")[0]?.ticker, "MCD");
  });
});
