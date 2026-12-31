import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  estimateMarkdownTokens,
  isMarkdownNegotiablePath,
  prefersMarkdown,
} from "./contentNegotiation";

describe("markdown content negotiation", () => {
  it("matches explicit text/markdown Accept headers with q >= text/html", () => {
    assert.equal(prefersMarkdown("text/markdown"), true);
    assert.equal(prefersMarkdown("text/markdown;q=1.0, text/html;q=0.5"), true);
    assert.equal(prefersMarkdown("text/html;q=0.8, text/markdown;q=0.8"), true);
    assert.equal(prefersMarkdown("text/x-markdown"), true);
  });

  it("returns false for browsers, wildcards, q=0, or lower priority than html", () => {
    assert.equal(prefersMarkdown(null), false);
    assert.equal(prefersMarkdown("*/*"), false);
    assert.equal(
      prefersMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
      false,
    );
    assert.equal(prefersMarkdown("text/markdown;q=0"), false);
    assert.equal(prefersMarkdown("text/html;q=1, text/markdown;q=0.5"), false);
  });

  it("scopes negotiable paths to homepage, stock, and compare routes", () => {
    assert.equal(isMarkdownNegotiablePath("/"), true);
    assert.equal(isMarkdownNegotiablePath("/stock/NVDA"), true);
    assert.equal(isMarkdownNegotiablePath("/compare/AAPL-vs-MSFT"), true);
    assert.equal(isMarkdownNegotiablePath("/screen"), false);
    assert.equal(isMarkdownNegotiablePath("/api/search"), false);
  });

  it("estimates positive token counts", () => {
    assert.equal(estimateMarkdownTokens("hello world!"), 3);
  });
});
