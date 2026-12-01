"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ChevronDown,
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
import { formatMessage, type Messages } from "@/lib/i18n/messages";
import type { ScreenerSlug } from "@/lib/queries/companies";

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

const VERDICT_BADGE_STYLES: Record<HealthVerdict, string> = {
  healthy:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300",
  watch:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300",
  high_risk:
    "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900/70 dark:bg-orange-950/60 dark:text-orange-300",
  critical:
    "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300",
  excluded:
    "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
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

  const filterDialogRef = useRef<HTMLDialogElement>(null);

  const availableVerdicts = useMemo(() => {
    const present = new Set(rows.map((r) => r.verdict));
    return VERDICT_ORDER.filter((v) => present.has(v));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (verdictFilter !== "all" && r.verdict !== verdictFilter) return false;
      if (cashFlowFilter === "burning" && r.isCashFlowPositive) return false;
      if (cashFlowFilter === "positive" && !r.isCashFlowPositive) return false;
      if (q) {
        const cleanName = (cleanCompanyName(r.name) || r.name).toLowerCase();
        if (
          !r.ticker.toLowerCase().includes(q) &&
          !cleanName.includes(q) &&
          !r.name.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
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
  }, [rows, query, verdictFilter, cashFlowFilter, sortBy, sortDir]);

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
    return "—";
  }

  function formatDilution(r: ScreenerRowItem): string {
    if (r.possibleReverseSplit) return "Split?";
    return formatPercent(r.shareDilution1yPct);
  }

  // Pick the 2 primary metrics most relevant to the current screener on mobile cards
  function getPrimaryMetrics(r: ScreenerRowItem): Array<{
    label: string;
    value: string;
    highlight?: "rose" | "emerald";
  }> {
    const runway = {
      label: screenMsg.colRunway,
      value: formatRunway(r),
      highlight:
        !r.isCashFlowPositive &&
        r.cashRunwayMonths !== null &&
        r.cashRunwayMonths < 12
          ? ("rose" as const)
          : r.isCashFlowPositive
            ? ("emerald" as const)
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
          ? ("emerald" as const)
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
                className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                {tab.title}
              </Link>
            );
          })}
        </nav>
        <p className="rounded-2xl border border-zinc-200 bg-white p-12 text-center text-base text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/70">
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
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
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
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-8 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={screenMsg.resetFilters}
                className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => filterDialogRef.current?.showModal()}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{screenMsg.filtersAndSort}</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Active filter summary & quick reset chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            {formatMessage(screenMsg.companiesCount, {
              count: filtered.length,
            })}
          </span>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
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
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                {verdictMsg[verdictFilter]}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {cashFlowFilter !== "all" && (
              <button
                type="button"
                onClick={() => setCashFlowFilter("all")}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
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
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                {sortLabels[sortBy]} ({sortDir === "asc" ? "↑" : "↓"})
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Desktop Filter & Sort Toolbar */}
      <div className="hidden flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 md:flex dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-60">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={screenMsg.filterPlaceholder}
              aria-label={screenMsg.filterPlaceholder}
              className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
              >
                {sortDir === "asc" ? "↑" : "↓"}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="font-medium text-zinc-500 dark:text-zinc-400">
            {formatMessage(screenMsg.companiesCount, {
              count: filtered.length,
            })}
          </span>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              {screenMsg.resetFilters}
            </button>
          )}
        </div>
      </div>

      {/* Empty Filter Match State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {screenMsg.noFilterMatches}
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {screenMsg.resetFilters}
          </button>
        </div>
      ) : (
        <>
          {/* Mobile View: Progressive-Disclosure Cards (default) or Scrollable Table */}
          <div className="md:hidden">
            {mobileView === "cards" ? (
              <div className="space-y-3">
                {visibleMobileRows.map((r) => {
                  const primaryMetrics = getPrimaryMetrics(r);
                  const displayName = cleanCompanyName(r.name) || r.name;
                  return (
                    <article
                      key={r.cik}
                      className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={localizePath(`/stock/${r.ticker}`, locale)}
                            className="inline-flex min-h-8 items-center font-mono text-base font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            {r.ticker}
                          </Link>
                          <div className="truncate text-sm text-zinc-700 dark:text-zinc-300">
                            {displayName}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                            VERDICT_BADGE_STYLES[r.verdict]
                          }`}
                        >
                          {verdictMsg[r.verdict]}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        {primaryMetrics.map((m) => (
                          <div
                            key={m.label}
                            className="rounded-xl bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60"
                          >
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {m.label}
                            </div>
                            <div
                              className={`tabular-nums mt-0.5 text-sm font-bold ${
                                m.highlight === "rose"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : m.highlight === "emerald"
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-zinc-900 dark:text-zinc-100"
                              }`}
                            >
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      <details className="group mt-3 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                          <span>{screenMsg.moreMetrics}</span>
                          <ChevronDown
                            className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="mt-2.5 space-y-3">
                          <dl className="grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
                              <dt className="text-zinc-500 dark:text-zinc-400">
                                {screenMsg.colRunway}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                                {formatRunway(r)}
                              </dd>
                            </div>
                            <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
                              <dt className="text-zinc-500 dark:text-zinc-400">
                                {screenMsg.colDilution1y}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                                {formatDilution(r)}
                              </dd>
                            </div>
                            <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
                              <dt className="text-zinc-500 dark:text-zinc-400">
                                {screenMsg.colLiquidity}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                                {formatCompactCurrency(
                                  r.totalLiquidityUsd,
                                  "USD",
                                  locale,
                                )}
                              </dd>
                            </div>
                            <div className="rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-950/60">
                              <dt className="text-zinc-500 dark:text-zinc-400">
                                {screenMsg.colFcfTtm}
                              </dt>
                              <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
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
                            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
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
                    className="flex min-h-11 w-full items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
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
                className="overflow-x-auto rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900/70"
              >
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/90 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                      <th className="sticky left-0 z-10 border-b border-zinc-200 bg-zinc-50 px-3.5 py-3 font-medium dark:border-zinc-800 dark:bg-zinc-950">
                        {screenMsg.colTicker}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 font-medium dark:border-zinc-800">
                        {screenMsg.colCompany}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 text-right font-medium dark:border-zinc-800">
                        {screenMsg.colRunway}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 text-right font-medium dark:border-zinc-800">
                        {screenMsg.colDilution1y}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 text-right font-medium dark:border-zinc-800">
                        {screenMsg.colLiquidity}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 text-right font-medium dark:border-zinc-800">
                        {screenMsg.colFcfTtm}
                      </th>
                      <th className="border-b border-zinc-200 px-3.5 py-3 text-right font-medium dark:border-zinc-800">
                        {screenMsg.colVerdict}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {filtered.map((r) => (
                      <tr key={r.cik}>
                        <td className="sticky left-0 z-10 border-b border-zinc-100 bg-white px-3.5 py-3 font-mono font-bold dark:border-zinc-800/70 dark:bg-zinc-900">
                          <Link
                            href={localizePath(`/stock/${r.ticker}`, locale)}
                            className="inline-flex min-h-8 items-center text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            {r.ticker}
                          </Link>
                        </td>
                        <td className="max-w-[160px] truncate border-b border-zinc-100 px-3.5 py-3 text-zinc-800 dark:border-zinc-800/70 dark:text-zinc-200">
                          {cleanCompanyName(r.name) || r.name}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-zinc-100 px-3.5 py-3 text-right dark:border-zinc-800/70">
                          {formatRunway(r)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-zinc-100 px-3.5 py-3 text-right dark:border-zinc-800/70">
                          {formatDilution(r)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-zinc-100 px-3.5 py-3 text-right dark:border-zinc-800/70">
                          {formatCompactCurrency(
                            r.totalLiquidityUsd,
                            "USD",
                            locale,
                          )}
                        </td>
                        <td className="tabular-nums whitespace-nowrap border-b border-zinc-100 px-3.5 py-3 text-right dark:border-zinc-800/70">
                          {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                        </td>
                        <td className="whitespace-nowrap border-b border-zinc-100 px-3.5 py-3 text-right font-semibold dark:border-zinc-800/70">
                          {verdictMsg[r.verdict]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Desktop 7-Column Sortable Table */}
          <div
            tabIndex={0}
            role="region"
            aria-label={activeTitle}
            className="hidden overflow-x-auto rounded-2xl border border-zinc-200/90 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900/70"
          >
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400">
                  <th className="px-5 py-3.5 font-medium">
                    {screenMsg.colTicker}
                  </th>
                  <th className="px-5 py-3.5 font-medium">
                    {screenMsg.colCompany}
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("runway")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {screenMsg.colRunway}
                      {sortBy === "runway" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("dilution")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {screenMsg.colDilution1y}
                      {sortBy === "dilution" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("liquidity")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {screenMsg.colLiquidity}
                      {sortBy === "liquidity" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort("fcf")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      {screenMsg.colFcfTtm}
                      {sortBy === "fcf" && (
                        <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">
                    {screenMsg.colVerdict}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filtered.map((r) => (
                  <tr
                    key={r.cik}
                    className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30"
                  >
                    <td className="px-5 py-4 font-mono font-bold">
                      <Link
                        href={localizePath(`/stock/${r.ticker}`, locale)}
                        className="text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        {r.ticker}
                      </Link>
                    </td>
                    <td className="max-w-[260px] truncate px-5 py-4 text-zinc-800 dark:text-zinc-200">
                      {cleanCompanyName(r.name) || r.name}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right">
                      {formatRunway(r)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right">
                      {formatDilution(r)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right">
                      {formatCompactCurrency(
                        r.totalLiquidityUsd,
                        "USD",
                        locale,
                      )}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-5 py-4 text-right">
                      {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">
                      {verdictMsg[r.verdict]}
                    </td>
                  </tr>
                ))}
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
          <div className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-zinc-200 bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                {screenMsg.filtersAndSort}
              </h2>
              <button
                type="button"
                onClick={() => filterDialogRef.current?.close()}
                aria-label={screenMsg.applyFilters}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Sort by */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {screenMsg.sortBy}
                  </span>
                  {sortBy !== "default" && (
                    <button
                      type="button"
                      onClick={() =>
                        setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
                      }
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:text-zinc-200"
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
                        className={`min-h-10 rounded-xl border px-3 text-xs font-medium transition-colors ${
                          active
                            ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
                <div className="mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {screenMsg.colVerdict}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setVerdictFilter("all")}
                    className={`min-h-10 rounded-xl border px-3 text-xs font-medium ${
                      verdictFilter === "all"
                        ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
                        className={`min-h-10 rounded-xl border px-3 text-xs font-medium ${
                          active
                            ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
                <div className="mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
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
                        className={`min-h-10 rounded-xl border px-3 text-xs font-medium ${
                          active
                            ? "border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile View Switcher (Cards vs Table) */}
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setMobileView("cards")}
                  aria-pressed={mobileView === "cards"}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                    mobileView === "cards"
                      ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView("table")}
                  aria-pressed={mobileView === "table"}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                    mobileView === "table"
                      ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Table</span>
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                {screenMsg.resetFilters}
              </button>
              <button
                type="button"
                onClick={() => filterDialogRef.current?.close()}
                className="inline-flex min-h-11 flex-2 items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-500"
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
