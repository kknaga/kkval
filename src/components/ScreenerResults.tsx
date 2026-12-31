"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ChevronDown,
  GitCompareArrows,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Table as TableIcon,
  X,
} from "lucide-react";
import type { HealthVerdict } from "@/db/schema";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatPercent,
  localizePath,
} from "@/lib/i18n/locales";
import { formatMessage } from "@/lib/i18n/format-message";
import type { Messages } from "@/lib/i18n/messages/types";
import type { ScreenerSlug } from "@/lib/queries/companies";
import { createSearchIndex } from "@/lib/search-engine";
import { canonicalizeCompareTickers, MAX_COMPARE_TICKERS } from "@/lib/seo";

export interface ScreenerRowItem {
  cik: string;
  ticker: string;
  name: string;
  verdict: HealthVerdict;
  cashRunwayMonths: number | null;
  isCashFlowPositive: boolean | null;
  possibleReverseSplit: boolean;
  shareDilution1yPct: number | null;
  totalLiquidityUsd: number | null;
  fcfTtmUsd: number | null;
}

interface ScreenerResultsProps {
  slug: ScreenerSlug;
  locale: string;
  activeTitle: string;
  rows: ScreenerRowItem[];
  screenerTabs: Array<{ slug: ScreenerSlug; title: string }>;
  screenMsg: Messages["screen"];
  verdictMsg: Messages["verdict"];
  cashFlowPositiveLabel: string;
  monthsSuffix: string;
}

type SortKey = "default" | "runway" | "dilution" | "liquidity" | "fcf";
type SortDir = "asc" | "desc";
type CashFlowFilter = "all" | "burning" | "positive";

const VERDICT_ORDER: readonly HealthVerdict[] = [
  "healthy",
  "watch",
  "high_risk",
  "critical",
  "excluded",
];

const VERDICT_BADGE_META: Record<
  HealthVerdict,
  { classes: string; symbol: string }
> = {
  healthy: {
    classes: "border-bull-border bg-bull-bg text-bull",
    symbol: "✓",
  },
  watch: {
    classes: "border-warn-border bg-warn-bg text-warn",
    symbol: "●",
  },
  high_risk: {
    classes: "border-warn-border bg-warn-bg text-warn",
    symbol: "▲",
  },
  critical: {
    classes: "border-bear-border bg-bear-bg text-bear",
    symbol: "▼",
  },
  excluded: {
    classes: "border-rule bg-subtle text-muted",
    symbol: "--",
  },
};

const MOBILE_INITIAL_LIMIT = 25;

function defaultSortDirFor(key: SortKey): SortDir {
  switch (key) {
    case "runway":
      return "asc";
    case "dilution":
    case "liquidity":
    case "fcf":
      return "desc";
    default:
      return "asc";
  }
}

function runwaySortValue(r: ScreenerRowItem): number | null {
  if (r.isCashFlowPositive) return Number.POSITIVE_INFINITY;
  return r.cashRunwayMonths;
}

export function ScreenerResults({
  slug,
  locale,
  activeTitle,
  rows,
  screenerTabs,
  screenMsg,
  verdictMsg,
  cashFlowPositiveLabel,
  monthsSuffix,
}: ScreenerResultsProps) {
  const [query, setQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<"all" | HealthVerdict>(
    "all",
  );
  const [cashFlowFilter, setCashFlowFilter] = useState<CashFlowFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const [showAllMobile, setShowAllMobile] = useState(false);
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);

  const filterDialogRef = useRef<HTMLDialogElement>(null);

  function toggleTickerSelection(ticker: string) {
    const upper = ticker.toUpperCase();
    setSelectedTickers((prev) => {
      if (prev.includes(upper)) return prev.filter((t) => t !== upper);
      if (prev.length >= MAX_COMPARE_TICKERS) return prev;
      return [...prev, upper];
    });
  }

  const compareHref = useMemo(() => {
    const canonical = canonicalizeCompareTickers(selectedTickers);
    if (!canonical) return null;
    return localizePath(`/compare/${canonical.slug}`, locale);
  }, [selectedTickers, locale]);

  const availableVerdicts = useMemo(() => {
    const present = new Set(rows.map((r) => r.verdict));
    return VERDICT_ORDER.filter((v) => present.has(v));
  }, [rows]);

  const rowSearchIndex = useMemo(
    () =>
      createSearchIndex(rows, {
        fields: [
          { name: "ticker", get: (r) => r.ticker, weight: 3 },
          {
            name: "name",
            get: (r) => [cleanCompanyName(r.name) || r.name, r.name],
            weight: 2.2,
          },
        ],
      }),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    const matched = q ? rowSearchIndex.matchSet(q) : null;
    const list = rows.filter((r) => {
      if (verdictFilter !== "all" && r.verdict !== verdictFilter) return false;
      if (cashFlowFilter === "burning" && r.isCashFlowPositive) return false;
      if (cashFlowFilter === "positive" && !r.isCashFlowPositive) return false;
      if (matched && !matched.has(r)) return false;
      return true;
    });

    if (sortBy === "default") {
      return list;
    }

    const sorted = [...list].sort((a, b) => {
      let va: number | null = null;
      let vb: number | null = null;
      if (sortBy === "runway") {
        va = runwaySortValue(a);
        vb = runwaySortValue(b);
      } else if (sortBy === "dilution") {
        va = a.possibleReverseSplit ? null : a.shareDilution1yPct;
        vb = b.possibleReverseSplit ? null : b.shareDilution1yPct;
      } else if (sortBy === "liquidity") {
        va = a.totalLiquidityUsd;
        vb = b.totalLiquidityUsd;
      } else if (sortBy === "fcf") {
        va = a.fcfTtmUsd;
        vb = b.fcfTtmUsd;
      }

      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (va === vb) return 0;
      return sortDir === "asc" ? va - vb : vb - va;
    });

    return sorted;
  }, [rows, query, rowSearchIndex, verdictFilter, cashFlowFilter, sortBy, sortDir]);

  const activeFilterCount =
    (verdictFilter !== "all" ? 1 : 0) +
    (cashFlowFilter !== "all" ? 1 : 0) +
    (sortBy !== "default" ? 1 : 0);

  const hasAnyFilter = activeFilterCount > 0 || query.trim().length > 0;

  function resetAllFilters() {
    setQuery("");
    setVerdictFilter("all");
    setCashFlowFilter("all");
    setSortBy("default");
    setSortDir("asc");
  }

  function toggleColumnSort(key: Exclude<SortKey, "default">) {
    if (sortBy === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(defaultSortDirFor(key));
    }
  }

  function formatRunway(r: ScreenerRowItem): string {
    if (r.isCashFlowPositive) return cashFlowPositiveLabel;
    if (r.cashRunwayMonths !== null) {
      return `${r.cashRunwayMonths.toFixed(1)} ${monthsSuffix}`;
    }
    return "--";
  }

  function formatDilution(r: ScreenerRowItem): string {
    if (r.possibleReverseSplit) return "Split?";
    return formatPercent(r.shareDilution1yPct);
  }

  function getPrimaryMetrics(r: ScreenerRowItem): Array<{
    label: string;
    value: string;
    highlight?: "bear" | "bull";
  }> {
    const runway = {
      label: screenMsg.colRunway,
      value: formatRunway(r),
      highlight:
        !r.isCashFlowPositive &&
        r.cashRunwayMonths !== null &&
        r.cashRunwayMonths < 12
          ? ("bear" as const)
          : r.isCashFlowPositive
            ? ("bull" as const)
            : undefined,
    };
    const dilution = {
      label: screenMsg.colDilution1y,
      value: formatDilution(r),
    };
    const liquidity = {
      label: screenMsg.colLiquidity,
      value: formatCompactCurrency(r.totalLiquidityUsd, "USD", locale),
    };
    const fcf = {
      label: screenMsg.colFcfTtm,
      value: formatCompactCurrency(r.fcfTtmUsd, "USD", locale),
      highlight:
        r.fcfTtmUsd !== null && r.fcfTtmUsd > 0
          ? ("bull" as const)
          : undefined,
    };

    if (
      slug === "small-caps-under-12-months-cash" ||
      slug === "highest-share-dilution-small-caps"
    ) {
      return [runway, dilution];
    }
    if (
      slug === "cash-rich-debt-free-small-caps" ||
      slug === "positive-free-cash-flow-small-caps"
    ) {
      return [liquidity, fcf];
    }
    return [runway, liquidity];
  }

  const sortLabels: Record<SortKey, string> = {
    default: screenMsg.sortDefault,
    runway: screenMsg.sortRunway,
    dilution: screenMsg.sortDilution,
    liquidity: screenMsg.sortLiquidity,
    fcf: screenMsg.sortFcf,
  };

  const visibleMobileRows =
    showAllMobile || hasAnyFilter
      ? filtered
      : filtered.slice(0, MOBILE_INITIAL_LIMIT);
  const hiddenMobileCount = Math.max(0, filtered.length - visibleMobileRows.length);

  if (rows.length === 0) {
    return (
      <div className="space-y-4">
        <nav
          aria-label="Screeners"
          className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          {screenerTabs.map((tab) => {
            const active = tab.slug === slug;
            return (
              <Link
                key={tab.slug}
                href={localizePath(`/screen/${tab.slug}`, locale)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-10 shrink-0 items-center rounded border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-bull bg-bull-bg font-semibold text-bull"
                    : "border-rule bg-surface text-muted hover:border-rule-strong hover:text-ink"
                }`}
              >
                {tab.title}
              </Link>
            );
          })}
        </nav>
        <p className="rounded-md border border-rule bg-surface p-12 text-center text-base text-muted">
          {screenMsg.empty}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Screener Switcher Pill Strip */}
      <nav
        aria-label="Screeners"
        className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {screenerTabs.map((tab) => {
          const active = tab.slug === slug;
          return (
            <Link
              key={tab.slug}
              href={localizePath(`/screen/${tab.slug}`, locale)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center rounded border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? "border-bull bg-bull-bg font-semibold text-bull"
                  : "border-rule bg-surface text-muted hover:border-rule-strong hover:text-ink"
              }`}
            >
              {tab.title}
            </Link>
          );
        })}
      </nav>

      {/* Mobile Compact Filter & Search Bar */}
      <div className="space-y-2.5 md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={screenMsg.filterPlaceholder}
              aria-label={screenMsg.filterPlaceholder}
              className="h-11 w-full rounded-md border border-rule bg-surface pl-9 pr-8 text-base text-ink placeholder:text-muted/80 focus:border-bull focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={screenMsg.resetFilters}
                className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => filterDialogRef.current?.showModal()}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-rule bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{screenMsg.filtersAndSort}</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-board px-1.5 font-mono text-[11px] font-bold text-board-ink">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Active filter summary & quick reset chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
          <span>
            {formatMessage(screenMsg.companiesCount, {
              count: filtered.length,
            })}
          </span>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-8 items-center gap-1 rounded px-2 font-semibold text-bull hover:bg-bull-bg"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {screenMsg.resetFilters}
            </button>
          )}
        </div>

        {activeFilterCount > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {verdictFilter !== "all" && (
              <button
                type="button"
                onClick={() => setVerdictFilter("all")}
                className="inline-flex min-h-9 items-center gap-1.5 rounded border border-bull-border bg-bull-bg px-3 text-xs font-medium text-bull"
              >
                {verdictMsg[verdictFilter]}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {cashFlowFilter !== "all" && (
              <button
                type="button"
                onClick={() => setCashFlowFilter("all")}
                className="inline-flex min-h-9 items-center gap-1.5 rounded border border-bull-border bg-bull-bg px-3 text-xs font-medium text-bull"
              >
                {cashFlowFilter === "burning"
                  ? screenMsg.cashFlowBurning
                  : cashFlowPositiveLabel}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {sortBy !== "default" && (
              <button
                type="button"
                onClick={() => {
                  setSortBy("default");
                  setSortDir("asc");
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded border border-bull-border bg-bull-bg px-3 text-xs font-medium text-bull"
              >
                {sortLabels[sortBy]} ({sortDir === "asc" ? "↑" : "↓"})
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Desktop Filter & Sort Toolbar */}
      <div className="hidden flex-wrap items-center justify-between gap-3 rounded-md border border-rule bg-surface p-3.5 md:flex">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-60">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={screenMsg.filterPlaceholder}
              aria-label={screenMsg.filterPlaceholder}
              className="h-9 w-full rounded-md border border-rule bg-page pl-8 pr-3 text-xs text-ink placeholder:text-muted/80 focus:border-bull focus:bg-surface focus:outline-none"
            />
          </div>

          <select
            aria-label={screenMsg.allVerdicts}
            value={verdictFilter}
            onChange={(e) =>
              setVerdictFilter(e.target.value as "all" | HealthVerdict)
            }
            className="kk-select h-9 px-2.5 text-xs font-medium"
          >
            <option value="all">{screenMsg.allVerdicts}</option>
            {availableVerdicts.map((v) => (
              <option key={v} value={v}>
                {verdictMsg[v]}
              </option>
            ))}
          </select>

          <select
            aria-label={screenMsg.cashFlowFilter}
            value={cashFlowFilter}
            onChange={(e) => setCashFlowFilter(e.target.value as CashFlowFilter)}
            className="kk-select h-9 px-2.5 text-xs font-medium"
          >
            <option value="all">
              {screenMsg.cashFlowFilter}: {screenMsg.cashFlowAll}
            </option>
            <option value="burning">{screenMsg.cashFlowBurning}</option>
            <option value="positive">{cashFlowPositiveLabel}</option>
          </select>

          <div className="inline-flex items-center gap-1">
            <select
              aria-label={screenMsg.sortBy}
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as SortKey;
                setSortBy(next);
                setSortDir(defaultSortDirFor(next));
              }}
              className="kk-select h-9 px-2.5 text-xs font-medium"
            >
              {(Object.keys(sortLabels) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {sortLabels[key]}
                </option>
              ))}
            </select>
            {sortBy !== "default" && (
              <button
                type="button"
                onClick={() =>
                  setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
                }
                aria-label={screenMsg.sortBy}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-rule bg-page font-mono text-xs font-semibold text-ink hover:bg-subtle"
              >
                {sortDir === "asc" ? "↑" : "↓"}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="font-medium text-muted">
            {formatMessage(screenMsg.companiesCount, {
              count: filtered.length,
            })}
          </span>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="cursor-pointer font-semibold text-bull hover:underline"
            >
              {screenMsg.resetFilters}
            </button>
          )}
        </div>
      </div>

      {/* Compare Selected Bar */}
      {selectedTickers.length > 0 && (
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-md border border-bull-border bg-bull-bg/95 px-4 py-2.5 shadow-md backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompareArrows
              className="h-4 w-4 text-bull"
              aria-hidden="true"
            />
            {selectedTickers.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleTickerSelection(t)}
                className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded border border-bull-border bg-surface px-2 py-0.5 font-mono text-xs font-bold text-bull"
              >
                <span>{t}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
            {selectedTickers.length < 2 && (
              <span className="text-xs text-muted">
                {screenMsg.compareHint}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedTickers([])}
              className="cursor-pointer font-mono text-xs font-medium text-muted hover:text-ink"
            >
              {screenMsg.clearSelection}
            </button>
            {compareHref ? (
              <Link
                href={compareHref}
                className="inline-flex min-h-9 items-center rounded-md bg-board px-3.5 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink hover:bg-bull"
              >
                {formatMessage(screenMsg.compareSelected, {
                  count: selectedTickers.length,
                })}{" "}
                →
              </Link>
            ) : (
              <span className="inline-flex min-h-9 items-center rounded-md border border-rule bg-surface px-3.5 font-mono text-xs font-semibold text-muted opacity-70">
                {formatMessage(screenMsg.compareSelected, {
                  count: selectedTickers.length,
                })}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Empty Filter Match State */}
      {filtered.length === 0 ? (
        <div className="rounded-md border border-rule bg-surface p-8 text-center">
          <p className="text-sm text-muted">{screenMsg.noFilterMatches}</p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 inline-flex min-h-11 items-center rounded-md border border-rule bg-page px-4 text-sm font-semibold text-ink hover:bg-subtle"
          >
            {screenMsg.resetFilters}
          </button>
        </div>
      ) : (
        <>
          {/* Mobile View: Cards (default) or Table */}
          <div className="md:hidden">
            {mobileView === "cards" ? (
              <div className="space-y-3">
                {visibleMobileRows.map((r) => {
                  const primaryMetrics = getPrimaryMetrics(r);
                  const displayName = cleanCompanyName(r.name) || r.name;
                  const verdictMeta = VERDICT_BADGE_META[r.verdict];
                  const isSelected = selectedTickers.includes(r.ticker);
                  const selectionDisabled =
                    !isSelected &&
                    selectedTickers.length >= MAX_COMPARE_TICKERS;
                  return (
                    <article
                      key={r.cik}
                      className="rounded-md border border-rule bg-surface p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={selectionDisabled}
                            onChange={() => toggleTickerSelection(r.ticker)}
                            aria-label={formatMessage(
                              screenMsg.selectForCompare,
                              { ticker: r.ticker },
                            )}
                            className="mt-1.5 h-5 w-5 shrink-0 rounded border-rule accent-bull disabled:opacity-40"
                          />
                          <div className="min-w-0 flex-1">
                            <Link
                              href={localizePath(`/stock/${r.ticker}`, locale)}
                              className="inline-flex min-h-8 items-center font-mono text-base font-bold text-bull hover:underline"
                            >
                              {r.ticker}
                            </Link>
                            <div className="truncate text-sm text-ink">
                              {displayName}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${verdictMeta.classes}`}
                        >
                          <span aria-hidden="true">{verdictMeta.symbol}</span>
                          <span>{verdictMsg[r.verdict]}</span>
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        {primaryMetrics.map((m) => (
                          <div
                            key={m.label}
                            className="rounded border border-rule bg-page/80 px-3 py-2"
                          >
                            <div className="font-mono text-[10px] uppercase text-muted">
                              {m.label}
                            </div>
                            <div
                              className={`tabular-nums mt-0.5 font-mono text-sm font-bold ${
                                m.highlight === "bear"
                                  ? "text-bear"
                                  : m.highlight === "bull"
                                    ? "text-bull"
                                    : "text-ink"
                              }`}
                            >
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      <details className="group mt-3 border-t border-rule pt-2.5">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between font-mono text-xs font-semibold text-muted">
                          <span>{screenMsg.moreMetrics}</span>
                          <ChevronDown
                            className="h-4 w-4 text-muted transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="mt-2.5 space-y-3">
                          <dl className="grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded border border-rule bg-page/70 p-2.5">
                              <dt className="text-muted">
                                {screenMsg.colRunway}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                                {formatRunway(r)}
                              </dd>
                            </div>
                            <div className="rounded border border-rule bg-page/70 p-2.5">
                              <dt className="text-muted">
                                {screenMsg.colDilution1y}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                                {formatDilution(r)}
                              </dd>
                            </div>
                            <div className="rounded border border-rule bg-page/70 p-2.5">
                              <dt className="text-muted">
                                {screenMsg.colLiquidity}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                                {formatCompactCurrency(
                                  r.totalLiquidityUsd,
                                  "USD",
                                  locale,
                                )}
                              </dd>
                            </div>
                            <div className="rounded border border-rule bg-page/70 p-2.5">
                              <dt className="text-muted">
                                {screenMsg.colFcfTtm}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                                {formatCompactCurrency(
                                  r.fcfTtmUsd,
                                  "USD",
                                  locale,
                                )}
                              </dd>
                            </div>
                          </dl>

                          <Link
                            href={localizePath(`/stock/${r.ticker}`, locale)}
                            className="flex min-h-11 w-full items-center justify-center rounded border border-bull-border bg-bull-bg px-4 font-mono text-xs font-semibold text-bull transition-colors hover:underline"
                          >
                            {screenMsg.viewFullCheck}
                          </Link>
                        </div>
                      </details>
                    </article>
                  );
                })}

                {hiddenMobileCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllMobile(true)}
                    className="flex min-h-11 w-full items-center justify-center rounded-md border border-rule bg-surface px-4 font-mono text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    {formatMessage(screenMsg.showMoreCount, {
                      count: hiddenMobileCount,
                    })}
                  </button>
                )}
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label={activeTitle}
                className="overflow-x-auto rounded-md border border-rule bg-surface"
              >
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead>
                    <tr className="bg-board font-mono text-[10px] tracking-wider uppercase text-board-ink">
                      <th className="sticky left-0 z-10 border-b border-brass-line/40 bg-board px-3.5 py-3 font-semibold">
                        {screenMsg.colTicker}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 font-semibold">
                        {screenMsg.colCompany}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 text-right font-semibold">
                        {screenMsg.colRunway}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 text-right font-semibold">
                        {screenMsg.colDilution1y}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 text-right font-semibold">
                        {screenMsg.colLiquidity}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 text-right font-semibold">
                        {screenMsg.colFcfTtm}
                      </th>
                      <th className="border-b border-brass-line/40 px-3.5 py-3 text-right font-semibold">
                        {screenMsg.colVerdict}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.cik}>
                        <td className="sticky left-0 z-10 border-b border-rule bg-surface px-3.5 py-3 font-mono font-bold">
                          <Link
                            href={localizePath(`/stock/${r.ticker}`, locale)}
                            className="inline-flex min-h-8 items-center text-bull hover:underline"
                          >
                            {r.ticker}
                          </Link>
                        </td>
                        <td className="max-w-[160px] truncate border-b border-rule px-3.5 py-3 text-ink">
                          {cleanCompanyName(r.name) || r.name}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-rule px-3.5 py-3 text-right font-mono">
                          {formatRunway(r)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-rule px-3.5 py-3 text-right font-mono">
                          {formatDilution(r)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-rule px-3.5 py-3 text-right font-mono">
                          {formatCompactCurrency(
                            r.totalLiquidityUsd,
                            "USD",
                            locale,
                          )}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-rule px-3.5 py-3 text-right font-mono">
                          {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                        </td>
                        <td className="whitespace-nowrap border-b border-rule px-3.5 py-3 text-right font-mono font-semibold">
                          {verdictMsg[r.verdict]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Desktop 7-Column Sortable Ledger Table */}
          <div
            tabIndex={0}
            role="region"
            aria-label={activeTitle}
            className="hidden overflow-x-auto rounded-md border border-rule bg-surface shadow-xs md:block"
          >
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-brass-line/40 bg-board font-mono text-[11px] tracking-wider uppercase text-board-ink">
                  <th className="w-10 px-3 py-3.5 text-center">
                    <span className="sr-only">{screenMsg.compareHint}</span>
                  </th>
                  <th className="px-5 py-3.5 font-semibold">
                    {screenMsg.colTicker}
                  </th>
                  <th className="px-5 py-3.5 font-semibold">
                    {screenMsg.colCompany}
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("runway")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#e7c473]"
                    >
                      {screenMsg.colRunway}
                      {sortBy === "runway" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("dilution")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#e7c473]"
                    >
                      {screenMsg.colDilution1y}
                      {sortBy === "dilution" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("liquidity")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#e7c473]"
                    >
                      {screenMsg.colLiquidity}
                      {sortBy === "liquidity" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("fcf")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#e7c473]"
                    >
                      {screenMsg.colFcfTtm}
                      {sortBy === "fcf" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    {screenMsg.colVerdict}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filtered.map((r) => {
                  const verdictMeta = VERDICT_BADGE_META[r.verdict];
                  const isSelected = selectedTickers.includes(r.ticker);
                  const selectionDisabled =
                    !isSelected &&
                    selectedTickers.length >= MAX_COMPARE_TICKERS;
                  return (
                    <tr
                      key={r.cik}
                      className="transition-colors hover:bg-subtle/45"
                    >
                      <td className="px-3 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={selectionDisabled}
                          onChange={() => toggleTickerSelection(r.ticker)}
                          aria-label={formatMessage(
                            screenMsg.selectForCompare,
                            { ticker: r.ticker },
                          )}
                          className="h-4 w-4 cursor-pointer rounded border-rule accent-bull disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold">
                        <Link
                          href={localizePath(`/stock/${r.ticker}`, locale)}
                          className="text-bull hover:underline"
                        >
                          {r.ticker}
                        </Link>
                      </td>
                      <td className="max-w-[260px] truncate px-5 py-3.5 text-ink">
                        {cleanCompanyName(r.name) || r.name}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-right font-mono">
                        {formatRunway(r)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-right font-mono">
                        {formatDilution(r)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-right font-mono">
                        {formatCompactCurrency(
                          r.totalLiquidityUsd,
                          "USD",
                          locale,
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-5 py-3.5 text-right font-mono">
                        {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${verdictMeta.classes}`}
                        >
                          <span aria-hidden="true">{verdictMeta.symbol}</span>
                          <span>{verdictMsg[r.verdict]}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Mobile Bottom Sheet Dialog for Filters & Sort */}
      <dialog
        ref={filterDialogRef}
        aria-label={screenMsg.filtersAndSort}
        onClick={(e) => {
          if (e.target === filterDialogRef.current) {
            filterDialogRef.current?.close();
          }
        }}
        className="kk-sheet-dialog"
      >
        <div
          className="flex h-dvh flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) filterDialogRef.current?.close();
          }}
        >
          <div className="max-h-[85dvh] overflow-y-auto rounded-t-xl border-t-2 border-rule-strong bg-surface px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">
                {screenMsg.filtersAndSort}
              </h2>
              <button
                type="button"
                onClick={() => filterDialogRef.current?.close()}
                aria-label={screenMsg.applyFilters}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Sort by */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase text-muted">
                    {screenMsg.sortBy}
                  </span>
                  {sortBy !== "default" && (
                    <button
                      type="button"
                      onClick={() =>
                        setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
                      }
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-rule px-2.5 font-mono text-xs font-semibold text-ink"
                    >
                      <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                      {sortDir === "asc" ? "↑" : "↓"}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(sortLabels) as SortKey[]).map((key) => {
                    const active = sortBy === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSortBy(key);
                          setSortDir(defaultSortDirFor(key));
                        }}
                        className={`min-h-10 rounded border px-3 text-xs font-medium transition-colors ${
                          active
                            ? "border-bull bg-bull-bg font-semibold text-bull"
                            : "border-rule bg-page text-ink"
                        }`}
                      >
                        {sortLabels[key]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Verdict filter */}
              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase text-muted">
                  {screenMsg.colVerdict}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setVerdictFilter("all")}
                    className={`min-h-10 rounded border px-3 text-xs font-medium ${
                      verdictFilter === "all"
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-page text-ink"
                    }`}
                  >
                    {screenMsg.allVerdicts}
                  </button>
                  {availableVerdicts.map((v) => {
                    const active = verdictFilter === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVerdictFilter(v)}
                        className={`min-h-10 rounded border px-3 text-xs font-medium ${
                          active
                            ? "border-bull bg-bull-bg font-semibold text-bull"
                            : "border-rule bg-page text-ink"
                        }`}
                      >
                        {verdictMsg[v]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cash flow filter */}
              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase text-muted">
                  {screenMsg.cashFlowFilter}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["all", screenMsg.cashFlowAll],
                      ["burning", screenMsg.cashFlowBurning],
                      ["positive", cashFlowPositiveLabel],
                    ] as const
                  ).map(([val, label]) => {
                    const active = cashFlowFilter === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCashFlowFilter(val)}
                        className={`min-h-10 rounded border px-3 text-xs font-medium ${
                          active
                            ? "border-bull bg-bull-bg font-semibold text-bull"
                            : "border-rule bg-page text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile View Switcher (Cards vs Table) */}
              <div className="flex items-center justify-between rounded border border-rule bg-page p-1.5">
                <button
                  type="button"
                  onClick={() => setMobileView("cards")}
                  aria-pressed={mobileView === "cards"}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded text-xs font-semibold ${
                    mobileView === "cards"
                      ? "bg-board text-board-ink shadow-xs"
                      : "text-muted"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView("table")}
                  aria-pressed={mobileView === "table"}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded text-xs font-semibold ${
                    mobileView === "table"
                      ? "bg-board text-board-ink shadow-xs"
                      : "text-muted"
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Table</span>
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3 border-t border-rule pt-4">
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-rule bg-page px-4 text-sm font-semibold text-ink"
              >
                {screenMsg.resetFilters}
              </button>
              <button
                type="button"
                onClick={() => filterDialogRef.current?.close()}
                className="inline-flex min-h-11 flex-2 items-center justify-center rounded-md bg-board px-5 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink hover:bg-bull"
              >
                {screenMsg.applyFilters} ({filtered.length})
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
