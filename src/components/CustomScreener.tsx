"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import {
  FinderAccordion,
  FinderDesktopSidebar,
  FinderRailToggleButton,
  FinderSidebarHeader,
  FinderWorkspace,
  useFinderSidebarLayout,
} from "@/components/finder/FinderShell";
import type { EntityClass, HealthVerdict, MarginTrend } from "@/db/schema";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import { formatMessage } from "@/lib/i18n/format-message";
import {
  formatCompactCurrency,
  formatPercent,
  localizePath,
} from "@/lib/i18n/locales";
import type { Messages } from "@/lib/i18n/messages/types";
import type {
  CustomScreenerResponse,
  CustomScreenerRowItem,
} from "@/lib/queries/screener";
import {
  ALL_PRESET_IDS,
  applyScreenerPreset,
  countActiveScreenerFilters,
  DEFAULT_SCREENER_FILTERS,
  defaultSortDirForScreener,
  detectMatchingPreset,
  EXCHANGE_OPTIONS,
  SCREENER_SLUGS,
  serializeScreenerSearchParams,
  type CustomScreenerFilters,
  type ScreenerCashFlowFilter,
  type ScreenerExchangeFilter,
  type ScreenerInsiderActivityFilter,
  type ScreenerPresetId,
  type ScreenerSlug,
  type ScreenerSortKey,
} from "@/lib/screener";
import { canonicalizeCompareTickers, MAX_COMPARE_TICKERS } from "@/lib/seo";

interface CustomScreenerProps {
  locale: string;
  initialFilters: CustomScreenerFilters;
  initialData: CustomScreenerResponse;
  screenMsg: Messages["screen"];
  verdictMsg: Messages["verdict"];
  entityClassMsg: Messages["entityClass"];
  marginTrendMsg: Messages["marginTrend"];
  netMarginLabel: string;
  cashFlowPositiveLabel: string;
  monthsSuffix: string;
}

const SELECTABLE_VERDICTS: readonly HealthVerdict[] = [
  "healthy",
  "watch",
  "high_risk",
  "critical",
];

const SELECTABLE_CLASSES: readonly EntityClass[] = [
  "operating",
  "biotech",
  "foreign",
  "reit",
  "financial",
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

function parseInputNum(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function formatNumInput(val: number | null): string {
  return val === null ? "" : String(val);
}

export function CustomScreener({
  locale,
  initialFilters,
  initialData,
  screenMsg,
  verdictMsg,
  entityClassMsg,
  marginTrendMsg,
  netMarginLabel,
  cashFlowPositiveLabel,
  monthsSuffix,
}: CustomScreenerProps) {
  const [filters, setFilters] = useState<CustomScreenerFilters>(initialFilters);
  const [data, setData] = useState<CustomScreenerResponse>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);
  const [liveStatus, setLiveStatus] = useState("");
  const [debounceToken, setDebounceToken] = useState<"immediate" | "debounced">("immediate");
  const [openGroups, setOpenGroups] = useState({
    quick: true,
    company: true,
    cash: true,
    dilution: false,
    growth: false,
  });

  const sidebarLayout = useFinderSidebarLayout({
    storageKey: "kkval_screen_sidebar_collapsed",
  });
  const searchInputRef = useRef<HTMLInputElement>(null);

  const dilutionActiveCount =
    (filters.dilutionMin !== null || filters.dilutionMax !== null ? 1 : 0) +
    (filters.debtCashMax !== null ? 1 : 0) +
    (filters.offeringsMax !== null ? 1 : 0);
  const growthActiveCount =
    (filters.revenueMinM !== null ? 1 : 0) +
    (filters.fcfMinM !== null ? 1 : 0) +
    (filters.revGrowthMin !== null ? 1 : 0) +
    (filters.netMarginMin !== null ? 1 : 0) +
    (filters.marginTrend !== "all" ? 1 : 0) +
    (filters.insiderActivity !== "all" ? 1 : 0) +
    (filters.minInstitutions !== null ? 1 : 0);

  const [prevSecondaryActive, setPrevSecondaryActive] = useState({
    dilution: false,
    growth: false,
  });
  const dilutionNowActive = dilutionActiveCount > 0;
  const growthNowActive = growthActiveCount > 0;
  if (
    dilutionNowActive !== prevSecondaryActive.dilution ||
    growthNowActive !== prevSecondaryActive.growth
  ) {
    setPrevSecondaryActive({
      dilution: dilutionNowActive,
      growth: growthNowActive,
    });
    if (
      (dilutionNowActive && !prevSecondaryActive.dilution) ||
      (growthNowActive && !prevSecondaryActive.growth)
    ) {
      setOpenGroups((prev) => ({
        ...prev,
        dilution:
          prev.dilution || (dilutionNowActive && !prevSecondaryActive.dilution),
        growth: prev.growth || (growthNowActive && !prevSecondaryActive.growth),
      }));
    }
  }

  const didMountRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mobileDialogRef = useRef<HTMLDialogElement>(null);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  const searchInputId = useId();
  const exchangeSelectId = useId();
  const marginTrendSelectId = useId();
  const insiderSelectId = useId();
  const sortSelectId = useId();

  const matchingPreset = useMemo(
    () => detectMatchingPreset(filters),
    [filters],
  );
  const activeCount = useMemo(
    () => countActiveScreenerFilters(filters),
    [filters],
  );

  function getPresetMeta(id: ScreenerPresetId): {
    title: string;
    description: string;
  } {
    if ((SCREENER_SLUGS as readonly string[]).includes(id)) {
      return screenMsg.cards[id as ScreenerSlug];
    }
    if (id === "high-growth-profitable") {
      return screenMsg.bonusPresets.highGrowthProfitable;
    }
    if (id === "share-buyback-leaders") {
      return screenMsg.bonusPresets.shareBuybackLeaders;
    }
    return screenMsg.bonusPresets.fundedBiotech;
  }

  function updateFilters(
    updater:
      | CustomScreenerFilters
      | ((prev: CustomScreenerFilters) => CustomScreenerFilters),
    mode: "immediate" | "debounced" = "immediate",
  ) {
    setDebounceToken(mode);
    setFilters((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return next;
    });
  }

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    const params = serializeScreenerSearchParams(filters);
    const queryStr = params.toString();
    const basePath = localizePath("/screen", locale);
    const nextUrl = queryStr ? `${basePath}?${queryStr}` : basePath;
    window.history.replaceState(null, "", nextUrl);

    const delayMs = debounceToken === "debounced" ? 260 : 0;
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);

      try {
        const res = await fetch(`/api/screener?${queryStr}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setIsLoading(false);
          return;
        }
        const json = (await res.json()) as CustomScreenerResponse;
        if (controller.signal.aborted) return;
        setData(json);
        setIsLoading(false);
        setLiveStatus(
          formatMessage(screenMsg.companiesCount, { count: json.totalCount }),
        );
      } catch {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [filters, locale, debounceToken, screenMsg.companiesCount]);

  function toggleArrayValue<T extends string>(arr: T[], item: T): T[] {
    return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
  }

  function toggleSort(key: ScreenerSortKey) {
    updateFilters((prev) => {
      const nextDir =
        prev.sort === key
          ? prev.dir === "asc"
            ? "desc"
            : "asc"
          : defaultSortDirForScreener(key);
      return {
        ...prev,
        sort: key,
        dir: nextDir,
        page: 1,
      };
    });
  }

  function resetAll() {
    updateFilters({ ...DEFAULT_SCREENER_FILTERS });
  }

  function copyShareLink() {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        if (sidebarLayout.isDesktopCollapsed) {
          sidebarLayout.toggleDesktopSidebar();
          requestAnimationFrame(() => searchInputRef.current?.focus());
        } else {
          searchInputRef.current?.focus();
        }
      } else if (e.key === "\\") {
        e.preventDefault();
        sidebarLayout.toggleDesktopSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarLayout]);

  function toggleCompareTicker(ticker: string) {
    const upper = ticker.toUpperCase();
    setSelectedTickers((prev) => {
      if (prev.includes(upper)) {
        return prev.filter((t) => t !== upper);
      }
      if (prev.length >= MAX_COMPARE_TICKERS) {
        return prev;
      }
      return [...prev, upper];
    });
  }

  const compareCanonical = useMemo(
    () => canonicalizeCompareTickers(selectedTickers),
    [selectedTickers],
  );

  function formatRunway(r: CustomScreenerRowItem): string {
    if (r.isCashFlowPositive) return cashFlowPositiveLabel;
    if (r.cashRunwayMonths !== null) {
      return `${r.cashRunwayMonths.toFixed(1)} ${monthsSuffix}`;
    }
    return "--";
  }

  function formatDilution(r: CustomScreenerRowItem): string {
    if (r.possibleReverseSplit) return "Split?";
    return formatPercent(r.shareDilution1yPct);
  }

  const sortLabels: Record<ScreenerSortKey, string> = {
    liquidity: screenMsg.sortLiquidity,
    fcf: screenMsg.sortFcf,
    revenue: screenMsg.sortRevenue,
    revGrowth: screenMsg.sortRevGrowth,
    netMargin: netMarginLabel,
    runway: screenMsg.sortRunway,
    dilution: screenMsg.sortDilution,
    debtCash: screenMsg.sortDebtCash,
    netCash: screenMsg.sortNetCash,
    insiderNet: screenMsg.sortInsiderNetBuy,
    ticker: screenMsg.sortTicker,
  };

  // Build active filter pills for transparent feedback & one-click removal
  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (filters.q.trim()) {
      chips.push({
        key: "q",
        label: `"${filters.q.trim()}"`,
        onRemove: () => updateFilters((p) => ({ ...p, q: "", page: 1 })),
      });
    }
    for (const v of filters.verdicts) {
      chips.push({
        key: `verdict-${v}`,
        label: verdictMsg[v],
        onRemove: () =>
          updateFilters((p) => ({
            ...p,
            verdicts: p.verdicts.filter((x) => x !== v),
            page: 1,
          })),
      });
    }
    for (const ec of filters.entityClasses) {
      chips.push({
        key: `class-${ec}`,
        label: entityClassMsg[ec],
        onRemove: () =>
          updateFilters((p) => ({
            ...p,
            entityClasses: p.entityClasses.filter((x) => x !== ec),
            page: 1,
          })),
      });
    }
    if (filters.exchange) {
      chips.push({
        key: "exchange",
        label: filters.exchange,
        onRemove: () => updateFilters((p) => ({ ...p, exchange: "", page: 1 })),
      });
    }
    if (filters.cashFlow !== "all") {
      chips.push({
        key: "cashFlow",
        label:
          filters.cashFlow === "positive"
            ? cashFlowPositiveLabel
            : screenMsg.cashFlowBurning,
        onRemove: () => updateFilters((p) => ({ ...p, cashFlow: "all", page: 1 })),
      });
    }
    if (filters.runwayMin !== null || filters.runwayMax !== null) {
      const min = filters.runwayMin !== null ? `${filters.runwayMin}` : "0";
      const max = filters.runwayMax !== null ? `${filters.runwayMax}` : "∞";
      chips.push({
        key: "runway",
        label: `${screenMsg.colRunway}: ${min}–${max} ${monthsSuffix}`,
        onRemove: () =>
          updateFilters((p) => ({
            ...p,
            runwayMin: null,
            runwayMax: null,
            page: 1,
          })),
      });
    }
    if (filters.liquidityMinM !== null || filters.liquidityMaxM !== null) {
      const min = filters.liquidityMinM !== null ? `$${filters.liquidityMinM}M` : "$0";
      const max = filters.liquidityMaxM !== null ? `$${filters.liquidityMaxM}M` : "∞";
      chips.push({
        key: "liquidity",
        label: `${screenMsg.sortLiquidity}: ${min}–${max}`,
        onRemove: () =>
          updateFilters((p) => ({
            ...p,
            liquidityMinM: null,
            liquidityMaxM: null,
            page: 1,
          })),
      });
    }
    if (filters.netCashPositive) {
      chips.push({
        key: "netCashPositive",
        label: screenMsg.quickNetCash,
        onRemove: () =>
          updateFilters((p) => ({ ...p, netCashPositive: false, page: 1 })),
      });
    }
    if (filters.dilutionMin !== null || filters.dilutionMax !== null) {
      const min = filters.dilutionMin !== null ? `${filters.dilutionMin}%` : "-∞";
      const max = filters.dilutionMax !== null ? `${filters.dilutionMax}%` : "∞";
      chips.push({
        key: "dilution",
        label: `${screenMsg.colDilution1y}: ${min} to ${max}`,
        onRemove: () =>
          updateFilters((p) => ({
            ...p,
            dilutionMin: null,
            dilutionMax: null,
            page: 1,
          })),
      });
    }
    if (filters.excludeReverseSplit) {
      chips.push({
        key: "excludeReverseSplit",
        label: screenMsg.quickExcludeSplits,
        onRemove: () =>
          updateFilters((p) => ({ ...p, excludeReverseSplit: false, page: 1 })),
      });
    }
    if (filters.debtCashMax !== null) {
      chips.push({
        key: "debtCashMax",
        label: `${screenMsg.colDebtCash} ≤ ${filters.debtCashMax}x`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, debtCashMax: null, page: 1 })),
      });
    }
    if (filters.offeringsMax !== null) {
      chips.push({
        key: "offeringsMax",
        label: `${screenMsg.offerings12m} ≤ ${filters.offeringsMax}`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, offeringsMax: null, page: 1 })),
      });
    }
    if (filters.fcfMinM !== null) {
      chips.push({
        key: "fcfMinM",
        label:
          filters.fcfMinM > 0 && filters.fcfMinM < 0.01
            ? screenMsg.quickPositiveFcf
            : `FCF ≥ $${filters.fcfMinM}M`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, fcfMinM: null, page: 1 })),
      });
    }
    if (filters.revenueMinM !== null) {
      chips.push({
        key: "revenueMinM",
        label: `${screenMsg.sortRevenue} ≥ $${filters.revenueMinM}M`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, revenueMinM: null, page: 1 })),
      });
    }
    if (filters.revGrowthMin !== null) {
      chips.push({
        key: "revGrowthMin",
        label: `${screenMsg.sortRevGrowth} ≥ ${filters.revGrowthMin}%`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, revGrowthMin: null, page: 1 })),
      });
    }
    if (filters.netMarginMin !== null) {
      chips.push({
        key: "netMarginMin",
        label: `${netMarginLabel} ≥ ${filters.netMarginMin}%`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, netMarginMin: null, page: 1 })),
      });
    }
    if (filters.marginTrend !== "all") {
      chips.push({
        key: "marginTrend",
        label: `${screenMsg.marginTrendLabel}: ${marginTrendMsg[filters.marginTrend]}`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, marginTrend: "all", page: 1 })),
      });
    }
    if (filters.insiderActivity !== "all") {
      const labelMap: Record<
        Exclude<ScreenerInsiderActivityFilter, "all">,
        string
      > = {
        net_buying: screenMsg.insiderNetBuying,
        any_buys: screenMsg.insiderAnyBuys,
        net_selling: screenMsg.insiderNetSelling,
      };
      chips.push({
        key: "insiderActivity",
        label: labelMap[filters.insiderActivity],
        onRemove: () =>
          updateFilters((p) => ({ ...p, insiderActivity: "all", page: 1 })),
      });
    }
    if (filters.minInstitutions !== null) {
      chips.push({
        key: "minInstitutions",
        label: `${screenMsg.minInstitutions} ≥ ${filters.minInstitutions}`,
        onRemove: () =>
          updateFilters((p) => ({ ...p, minInstitutions: null, page: 1 })),
      });
    }

    return chips;
  }, [
    filters,
    verdictMsg,
    entityClassMsg,
    marginTrendMsg,
    screenMsg,
    cashFlowPositiveLabel,
    monthsSuffix,
    netMarginLabel,
  ]);

  function renderFilterFieldsets(idPrefix: string) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {/* Group 1: Company & Health */}
        <fieldset className="space-y-3 rounded-md border border-rule bg-page/60 p-3.5">
          <legend className="px-1.5 font-mono text-[11px] font-bold tracking-wider uppercase text-brass">
            {screenMsg.groupCompany}
          </legend>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.colVerdict}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SELECTABLE_VERDICTS.map((v) => {
                const active = filters.verdicts.includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        verdicts: toggleArrayValue(p.verdicts, v),
                        page: 1,
                      }))
                    }
                    className={`min-h-8 cursor-pointer rounded border px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {verdictMsg[v]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.sectorType}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SELECTABLE_CLASSES.map((ec) => {
                const active = filters.entityClasses.includes(ec);
                return (
                  <button
                    key={ec}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        entityClasses: toggleArrayValue(p.entityClasses, ec),
                        page: 1,
                      }))
                    }
                    className={`min-h-8 cursor-pointer rounded border px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {entityClassMsg[ec]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label
              htmlFor={`${idPrefix}-${exchangeSelectId}`}
              className="text-xs font-semibold text-ink"
            >
              {screenMsg.exchangeLabel}
            </label>
            <select
              id={`${idPrefix}-${exchangeSelectId}`}
              value={filters.exchange}
              onChange={(e) =>
                updateFilters((p) => ({
                  ...p,
                  exchange: e.target.value as ScreenerExchangeFilter,
                  page: 1,
                }))
              }
              className="kk-select h-9 px-2.5 text-xs font-medium"
            >
              {EXCHANGE_OPTIONS.map((ex) => (
                <option key={ex || "all"} value={ex}>
                  {ex || screenMsg.allExchanges}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        {/* Group 2: Cash & Runway */}
        <fieldset className="space-y-3 rounded-md border border-rule bg-page/60 p-3.5">
          <legend className="px-1.5 font-mono text-[11px] font-bold tracking-wider uppercase text-brass">
            {screenMsg.groupCash}
          </legend>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.cashFlowFilter}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", screenMsg.cashFlowAll],
                  ["positive", cashFlowPositiveLabel],
                  ["burning", screenMsg.cashFlowBurning],
                ] as Array<[ScreenerCashFlowFilter, string]>
              ).map(([val, label]) => {
                const active = filters.cashFlow === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({ ...p, cashFlow: val, page: 1 }))
                    }
                    className={`min-h-8 cursor-pointer rounded border px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                {screenMsg.runwayMonths}
              </span>
              <div className="flex gap-1">
                {[
                  { label: "<12m", min: null, max: 12 },
                  { label: "12m+", min: 12, max: null },
                  { label: "24m+", min: 24, max: null },
                ].map((q) => {
                  const active =
                    filters.runwayMin === q.min && filters.runwayMax === q.max;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          runwayMin: active ? null : q.min,
                          runwayMax: active ? null : q.max,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.runwayMonths} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.runwayMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      runwayMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.runwayMonths} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.runwayMax)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      runwayMax: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink">
              {screenMsg.liquidityM}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.liquidityM} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.liquidityMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      liquidityMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.liquidityM} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.liquidityMaxM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      liquidityMaxM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>
        </fieldset>

        {/* Group 3: Dilution & Debt */}
        <fieldset className="space-y-3 rounded-md border border-rule bg-page/60 p-3.5">
          <legend className="px-1.5 font-mono text-[11px] font-bold tracking-wider uppercase text-brass">
            {screenMsg.groupDilution}
          </legend>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                {screenMsg.dilution1yPct}
              </span>
              <div className="flex gap-1">
                {[
                  { label: "≤0%", min: null, max: 0 },
                  { label: "≤5%", min: null, max: 5 },
                  { label: "20%+", min: 20, max: null },
                ].map((q) => {
                  const active =
                    filters.dilutionMin === q.min &&
                    filters.dilutionMax === q.max;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          dilutionMin: active ? null : q.min,
                          dilutionMax: active ? null : q.max,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.dilution1yPct} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.dilutionMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      dilutionMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.dilution1yPct} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.dilutionMax)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      dilutionMax: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-debt-max`}
                className="text-xs font-semibold text-ink"
              >
                {screenMsg.maxDebtCash}
              </label>
              <div className="flex gap-1">
                {[0.35, 1, 2].map((val) => {
                  const active = filters.debtCashMax === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          debtCashMax: active ? null : val,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      ≤{val}x
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id={`${idPrefix}-debt-max`}
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder={screenMsg.maxPlaceholder}
              value={formatNumInput(filters.debtCashMax)}
              onChange={(e) =>
                updateFilters(
                  (p) => ({
                    ...p,
                    debtCashMax: parseInputNum(e.target.value),
                    page: 1,
                  }),
                  "debounced",
                )
              }
              className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-ink">
              {screenMsg.offerings12m}
            </span>
            <div className="flex gap-1.5">
              {(
                [
                  [null, screenMsg.cashFlowAll],
                  [0, screenMsg.offeringsNone],
                ] as const
              ).map(([val, label]) => {
                const active = filters.offeringsMax === val;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        offeringsMax: val,
                        page: 1,
                      }))
                    }
                    className={`min-h-8 cursor-pointer rounded border px-2.5 text-xs font-medium ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </fieldset>

        {/* Group 4: Growth & Insiders */}
        <fieldset className="space-y-3 rounded-md border border-rule bg-page/60 p-3.5">
          <legend className="px-1.5 font-mono text-[11px] font-bold tracking-wider uppercase text-brass">
            {screenMsg.groupGrowth}
          </legend>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor={`${idPrefix}-rev-min`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.revenueM}
              </label>
              <input
                id={`${idPrefix}-rev-min`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.revenueMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      revenueMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-fcf-min`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.fcfM}
              </label>
              <input
                id={`${idPrefix}-fcf-min`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.fcfMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      fcfMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-rev-growth`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.revGrowthPct}
              </label>
              <input
                id={`${idPrefix}-rev-growth`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.revGrowthMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      revGrowthMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-net-margin`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {netMarginLabel} (%)
              </label>
              <input
                id={`${idPrefix}-net-margin`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.netMarginMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      netMarginMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${idPrefix}-${marginTrendSelectId}`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.marginTrendLabel}
              </label>
              <select
                id={`${idPrefix}-${marginTrendSelectId}`}
                value={filters.marginTrend}
                onChange={(e) =>
                  updateFilters((p) => ({
                    ...p,
                    marginTrend: e.target.value as "all" | MarginTrend,
                    page: 1,
                  }))
                }
                className="kk-select h-9 w-full px-2 text-xs font-medium"
              >
                <option value="all">{screenMsg.cashFlowAll}</option>
                <option value="expanding">{marginTrendMsg.expanding}</option>
                <option value="stable">{marginTrendMsg.stable}</option>
                <option value="compressing">{marginTrendMsg.compressing}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-${insiderSelectId}`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.insiderLabel}
              </label>
              <select
                id={`${idPrefix}-${insiderSelectId}`}
                value={filters.insiderActivity}
                onChange={(e) =>
                  updateFilters((p) => ({
                    ...p,
                    insiderActivity: e.target
                      .value as ScreenerInsiderActivityFilter,
                    page: 1,
                  }))
                }
                className="kk-select h-9 w-full px-2 text-xs font-medium"
              >
                <option value="all">{screenMsg.insiderAll}</option>
                <option value="net_buying">{screenMsg.insiderNetBuying}</option>
                <option value="any_buys">{screenMsg.insiderAnyBuys}</option>
                <option value="net_selling">{screenMsg.insiderNetSelling}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-min-inst`}
                className="mb-1 block text-xs font-semibold text-ink"
              >
                {screenMsg.minInstitutions}
              </label>
              <input
                id={`${idPrefix}-min-inst`}
                type="number"
                inputMode="numeric"
                min={0}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.minInstitutions)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      minInstitutions: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-9 w-full rounded border border-rule bg-surface px-2.5 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>
        </fieldset>
      </div>
    );
  }

  const quickTogglePills = [
    {
      label: screenMsg.quickPositiveFcf,
      active: filters.fcfMinM !== null && filters.fcfMinM > 0,
      onClick: () =>
        updateFilters((p) => ({
          ...p,
          fcfMinM: p.fcfMinM !== null && p.fcfMinM > 0 ? null : 0.001,
          page: 1,
        })),
    },
    {
      label: screenMsg.quickNetCash,
      active: filters.netCashPositive,
      onClick: () =>
        updateFilters((p) => ({
          ...p,
          netCashPositive: !p.netCashPositive,
          page: 1,
        })),
    },
    {
      label: screenMsg.quickInsiderBuys,
      active: filters.insiderActivity === "net_buying",
      onClick: () =>
        updateFilters((p) => ({
          ...p,
          insiderActivity:
            p.insiderActivity === "net_buying" ? "all" : "net_buying",
          page: 1,
        })),
    },
    {
      label: screenMsg.quickNoOfferings,
      active: filters.offeringsMax === 0,
      onClick: () =>
        updateFilters((p) => ({
          ...p,
          offeringsMax: p.offeringsMax === 0 ? null : 0,
          page: 1,
        })),
    },
    {
      label: screenMsg.quickExcludeSplits,
      active: filters.excludeReverseSplit,
      onClick: () =>
        updateFilters((p) => ({
          ...p,
          excludeReverseSplit: !p.excludeReverseSplit,
          page: 1,
        })),
    },
  ];

  const companyActiveCount =
    filters.verdicts.length +
    filters.entityClasses.length +
    (filters.exchange ? 1 : 0);
  const cashActiveCount =
    (filters.cashFlow !== "all" ? 1 : 0) +
    (filters.runwayMin !== null || filters.runwayMax !== null ? 1 : 0) +
    (filters.liquidityMinM !== null || filters.liquidityMaxM !== null ? 1 : 0);

  function renderQuickToggles() {
    return (
      <div className="flex flex-wrap gap-1.5">
        {quickTogglePills.map((pill) => (
          <button
            key={pill.label}
            type="button"
            aria-pressed={pill.active}
            onClick={pill.onClick}
            className={`min-h-7 cursor-pointer rounded border px-2 py-1 text-[11.5px] font-medium transition-colors ${
              pill.active
                ? "border-bull-border bg-bull-bg font-semibold text-bull"
                : "border-rule bg-page text-muted hover:border-rule-strong hover:text-ink"
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>
    );
  }

  function renderSidebarAccordions(idPrefix: string) {
    return (
      <div className="divide-y divide-rule">
        <FinderAccordion
          title={screenMsg.presetsLabel}
          open={openGroups.quick}
          onToggle={() => setOpenGroups((p) => ({ ...p, quick: !p.quick }))}
          activeCount={quickTogglePills.filter((p) => p.active).length}
        >
          {renderQuickToggles()}
        </FinderAccordion>

        <FinderAccordion
          title={screenMsg.groupCompany}
          open={openGroups.company}
          onToggle={() => setOpenGroups((p) => ({ ...p, company: !p.company }))}
          activeCount={companyActiveCount}
        >
          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.colVerdict}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SELECTABLE_VERDICTS.map((v) => {
                const active = filters.verdicts.includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        verdicts: toggleArrayValue(p.verdicts, v),
                        page: 1,
                      }))
                    }
                    className={`min-h-7 cursor-pointer rounded border px-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-page text-muted hover:text-ink"
                    }`}
                  >
                    {verdictMsg[v]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.sectorType}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SELECTABLE_CLASSES.map((ec) => {
                const active = filters.entityClasses.includes(ec);
                return (
                  <button
                    key={ec}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        entityClasses: toggleArrayValue(p.entityClasses, ec),
                        page: 1,
                      }))
                    }
                    className={`min-h-7 cursor-pointer rounded border px-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-page text-muted hover:text-ink"
                    }`}
                  >
                    {entityClassMsg[ec]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`${idPrefix}-${exchangeSelectId}`}
              className="block text-xs font-semibold text-ink"
            >
              {screenMsg.exchangeLabel}
            </label>
            <select
              id={`${idPrefix}-${exchangeSelectId}`}
              value={filters.exchange}
              onChange={(e) =>
                updateFilters((p) => ({
                  ...p,
                  exchange: e.target.value as ScreenerExchangeFilter,
                  page: 1,
                }))
              }
              className="kk-select h-8 w-full px-2.5 text-xs font-medium"
            >
              {EXCHANGE_OPTIONS.map((ex) => (
                <option key={ex || "all"} value={ex}>
                  {ex || screenMsg.allExchanges}
                </option>
              ))}
            </select>
          </div>
        </FinderAccordion>

        <FinderAccordion
          title={screenMsg.groupCash}
          open={openGroups.cash}
          onToggle={() => setOpenGroups((p) => ({ ...p, cash: !p.cash }))}
          activeCount={cashActiveCount}
        >
          <div>
            <div className="mb-1.5 text-xs font-semibold text-ink">
              {screenMsg.cashFlowFilter}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", screenMsg.cashFlowAll],
                  ["positive", cashFlowPositiveLabel],
                  ["burning", screenMsg.cashFlowBurning],
                ] as Array<[ScreenerCashFlowFilter, string]>
              ).map(([val, label]) => {
                const active = filters.cashFlow === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({ ...p, cashFlow: val, page: 1 }))
                    }
                    className={`min-h-7 cursor-pointer rounded border px-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-page text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-semibold text-ink">
                {screenMsg.runwayMonths}
              </span>
              <div className="flex gap-1">
                {[
                  { label: "<12m", min: null, max: 12 },
                  { label: "12m+", min: 12, max: null },
                  { label: "24m+", min: 24, max: null },
                ].map((q) => {
                  const active =
                    filters.runwayMin === q.min && filters.runwayMax === q.max;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          runwayMin: active ? null : q.min,
                          runwayMax: active ? null : q.max,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-page text-muted hover:text-ink"
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.runwayMonths} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.runwayMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      runwayMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.runwayMonths} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.runwayMax)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      runwayMax: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink">
              {screenMsg.liquidityM}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.liquidityM} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.liquidityMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      liquidityMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.liquidityM} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.liquidityMaxM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      liquidityMaxM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>
        </FinderAccordion>

        <FinderAccordion
          title={screenMsg.groupDilution}
          open={openGroups.dilution}
          onToggle={() =>
            setOpenGroups((p) => ({ ...p, dilution: !p.dilution }))
          }
          activeCount={dilutionActiveCount}
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-semibold text-ink">
                {screenMsg.dilution1yPct}
              </span>
              <div className="flex gap-1">
                {[
                  { label: "≤0%", min: null, max: 0 },
                  { label: "≤5%", min: null, max: 5 },
                  { label: "20%+", min: 20, max: null },
                ].map((q) => {
                  const active =
                    filters.dilutionMin === q.min &&
                    filters.dilutionMax === q.max;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          dilutionMin: active ? null : q.min,
                          dilutionMax: active ? null : q.max,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-page text-muted hover:text-ink"
                      }`}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.dilution1yPct} ${screenMsg.minPlaceholder}`}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.dilutionMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      dilutionMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                aria-label={`${screenMsg.dilution1yPct} ${screenMsg.maxPlaceholder}`}
                placeholder={screenMsg.maxPlaceholder}
                value={formatNumInput(filters.dilutionMax)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      dilutionMax: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label
                htmlFor={`${idPrefix}-debt-max`}
                className="text-xs font-semibold text-ink"
              >
                {screenMsg.maxDebtCash}
              </label>
              <div className="flex gap-1">
                {[0.35, 1, 2].map((val) => {
                  const active = filters.debtCashMax === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({
                          ...p,
                          debtCashMax: active ? null : val,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? "border-bull bg-bull-bg text-bull"
                          : "border-rule bg-page text-muted hover:text-ink"
                      }`}
                    >
                      ≤{val}x
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id={`${idPrefix}-debt-max`}
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder={screenMsg.maxPlaceholder}
              value={formatNumInput(filters.debtCashMax)}
              onChange={(e) =>
                updateFilters(
                  (p) => ({
                    ...p,
                    debtCashMax: parseInputNum(e.target.value),
                    page: 1,
                  }),
                  "debounced",
                )
              }
              className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              {screenMsg.offerings12m}
            </span>
            <div className="flex gap-1.5">
              {(
                [
                  [null, screenMsg.cashFlowAll],
                  [0, screenMsg.offeringsNone],
                ] as const
              ).map(([val, label]) => {
                const active = filters.offeringsMax === val;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateFilters((p) => ({
                        ...p,
                        offeringsMax: val,
                        page: 1,
                      }))
                    }
                    className={`min-h-7 cursor-pointer rounded border px-2 text-xs font-medium ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-page text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </FinderAccordion>

        <FinderAccordion
          title={screenMsg.groupGrowth}
          open={openGroups.growth}
          onToggle={() => setOpenGroups((p) => ({ ...p, growth: !p.growth }))}
          activeCount={growthActiveCount}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor={`${idPrefix}-rev-min`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.revenueM}
              </label>
              <input
                id={`${idPrefix}-rev-min`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.revenueMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      revenueMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-fcf-min`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.fcfM}
              </label>
              <input
                id={`${idPrefix}-fcf-min`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.fcfMinM)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      fcfMinM: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-rev-growth`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.revGrowthPct}
              </label>
              <input
                id={`${idPrefix}-rev-growth`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.revGrowthMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      revGrowthMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-net-margin`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {netMarginLabel} (%)
              </label>
              <input
                id={`${idPrefix}-net-margin`}
                type="number"
                inputMode="decimal"
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.netMarginMin)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      netMarginMin: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <label
                htmlFor={`${idPrefix}-${marginTrendSelectId}`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.marginTrendLabel}
              </label>
              <select
                id={`${idPrefix}-${marginTrendSelectId}`}
                value={filters.marginTrend}
                onChange={(e) =>
                  updateFilters((p) => ({
                    ...p,
                    marginTrend: e.target.value as "all" | MarginTrend,
                    page: 1,
                  }))
                }
                className="kk-select h-8 w-full px-2 text-xs font-medium"
              >
                <option value="all">{screenMsg.cashFlowAll}</option>
                <option value="expanding">{marginTrendMsg.expanding}</option>
                <option value="stable">{marginTrendMsg.stable}</option>
                <option value="compressing">{marginTrendMsg.compressing}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-${insiderSelectId}`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.insiderLabel}
              </label>
              <select
                id={`${idPrefix}-${insiderSelectId}`}
                value={filters.insiderActivity}
                onChange={(e) =>
                  updateFilters((p) => ({
                    ...p,
                    insiderActivity: e.target
                      .value as ScreenerInsiderActivityFilter,
                    page: 1,
                  }))
                }
                className="kk-select h-8 w-full px-2 text-xs font-medium"
              >
                <option value="all">{screenMsg.insiderAll}</option>
                <option value="net_buying">{screenMsg.insiderNetBuying}</option>
                <option value="any_buys">{screenMsg.insiderAnyBuys}</option>
                <option value="net_selling">{screenMsg.insiderNetSelling}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-min-inst`}
                className="mb-1 block text-[11px] font-semibold text-ink"
              >
                {screenMsg.minInstitutions}
              </label>
              <input
                id={`${idPrefix}-min-inst`}
                type="number"
                inputMode="numeric"
                min={0}
                placeholder={screenMsg.minPlaceholder}
                value={formatNumInput(filters.minInstitutions)}
                onChange={(e) =>
                  updateFilters(
                    (p) => ({
                      ...p,
                      minInstitutions: parseInputNum(e.target.value),
                      page: 1,
                    }),
                    "debounced",
                  )
                }
                className="h-8 w-full rounded border border-rule bg-page px-2 font-mono text-base text-ink focus:border-bull focus:outline-none md:text-xs"
              />
            </div>
          </div>
        </FinderAccordion>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Live region for screen readers */}
      <div className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </div>

      <FinderWorkspace isDesktopCollapsed={sidebarLayout.isDesktopCollapsed}>
        <FinderDesktopSidebar
          isCollapsed={sidebarLayout.isDesktopCollapsed}
          ariaLabel={screenMsg.filtersAndSort}
          header={
            <FinderSidebarHeader
              query={filters.q}
              onQueryChange={(val) =>
                updateFilters((p) => ({ ...p, q: val, page: 1 }), "debounced")
              }
              onClearQuery={() =>
                updateFilters((p) => ({ ...p, q: "", page: 1 }))
              }
              searchInputRef={searchInputRef}
              searchPlaceholder={screenMsg.searchPlaceholder}
              searchAriaLabel={screenMsg.searchPlaceholder}
              clearLabel={screenMsg.resetFilters}
              activeCount={activeCount}
              onResetAll={resetAll}
              resetLabel={screenMsg.resetFilters}
              onCopyUrl={copyShareLink}
              copyUrlTitle={screenMsg.copyLink}
              onCollapse={sidebarLayout.collapseDesktopSidebar}
              collapseTitle={`${screenMsg.hideFilters} (\\)`}
            />
          }
        >
          {renderSidebarAccordions("sidebar")}
        </FinderDesktopSidebar>

        <div className="min-w-0 space-y-4">
          {/* Starting Presets Strip */}
          <section aria-label={screenMsg.presetsLabel} className="space-y-2">
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={resetAll}
                aria-pressed={activeCount === 0 && !matchingPreset}
                className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  activeCount === 0 && !matchingPreset
                    ? "border-bull bg-bull-bg font-semibold text-bull"
                    : "border-rule bg-surface text-muted hover:border-rule-strong hover:text-ink"
                }`}
              >
                {screenMsg.customPreset}
              </button>

              {ALL_PRESET_IDS.map((presetId) => {
                const active = matchingPreset === presetId;
                const meta = getPresetMeta(presetId);
                return (
                  <button
                    key={presetId}
                    type="button"
                    title={meta.description}
                    aria-pressed={active}
                    onClick={() => updateFilters(applyScreenerPreset(presetId))}
                    className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "border-bull bg-bull-bg font-semibold text-bull"
                        : "border-rule bg-surface text-muted hover:border-rule-strong hover:text-ink"
                    }`}
                  >
                    {meta.title}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Compact Toolbar + Active Chips */}
          <search className="space-y-2.5 rounded-md border border-rule bg-surface p-3">
            <div
              ref={resultsTopRef}
              className="flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <FinderRailToggleButton
                  label={screenMsg.showFilters}
                  activeCount={activeCount}
                  isDesktopCollapsed={sidebarLayout.isDesktopCollapsed}
                  onOpenMobile={() => mobileDialogRef.current?.showModal()}
                  onExpandDesktop={sidebarLayout.toggleDesktopSidebar}
                />

                <div className="relative min-w-[160px] flex-1 lg:hidden">
                  <label htmlFor={searchInputId} className="sr-only">
                    {screenMsg.searchPlaceholder}
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    inputMode="search"
                    value={filters.q}
                    onChange={(e) =>
                      updateFilters(
                        (p) => ({ ...p, q: e.target.value, page: 1 }),
                        "debounced",
                      )
                    }
                    placeholder={screenMsg.searchPlaceholder}
                    className="h-10 w-full rounded-md border border-rule bg-page pl-9 pr-8 text-base text-ink placeholder:text-muted/80 focus:border-bull focus:bg-surface focus:outline-none"
                  />
                  {filters.q && (
                    <button
                      type="button"
                      onClick={() =>
                        updateFilters((p) => ({ ...p, q: "", page: 1 }))
                      }
                      aria-label={screenMsg.resetFilters}
                      className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <span className="font-mono text-xs font-semibold text-muted tabular-nums">
                  {isLoading
                    ? screenMsg.loading
                    : formatMessage(screenMsg.companiesCount, {
                        count: data.totalCount,
                      })}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <label htmlFor={sortSelectId} className="sr-only">
                  {screenMsg.sortBy}
                </label>
                <select
                  id={sortSelectId}
                  value={filters.sort}
                  onChange={(e) => {
                    const nextSort = e.target.value as ScreenerSortKey;
                    updateFilters((p) => ({
                      ...p,
                      sort: nextSort,
                      dir: defaultSortDirForScreener(nextSort),
                      page: 1,
                    }));
                  }}
                  className="kk-select h-10 px-2.5 text-xs font-medium lg:h-9"
                >
                  {(Object.keys(sortLabels) as ScreenerSortKey[]).map((key) => (
                    <option key={key} value={key}>
                      {screenMsg.sortBy}: {sortLabels[key]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    updateFilters((p) => ({
                      ...p,
                      dir: p.dir === "asc" ? "desc" : "asc",
                      page: 1,
                    }))
                  }
                  aria-label={`${screenMsg.sortBy} (${filters.dir})`}
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-rule bg-page font-mono text-xs font-bold text-ink hover:bg-subtle lg:h-9 lg:w-9"
                >
                  {filters.dir === "asc" ? "↑" : "↓"}
                </button>
              </div>
            </div>

            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-rule pt-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded border border-bull-border bg-bull-bg px-2 font-mono text-[11px] font-medium text-bull hover:opacity-80"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </search>

      {/* Compare Selected Bar */}
      {selectedTickers.length > 0 && (
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-md border border-bull-border bg-bull-bg px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {selectedTickers.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleCompareTicker(t)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded border border-bull-border bg-surface px-2.5 font-mono text-xs font-bold text-bull hover:bg-page"
              >
                <span>{t}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
            {selectedTickers.length < 2 && (
              <span className="text-xs font-medium text-bull">
                {screenMsg.compareHint}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedTickers([])}
              className="cursor-pointer font-mono text-xs font-semibold text-muted hover:text-ink"
            >
              {screenMsg.clearSelection}
            </button>
            {compareCanonical ? (
              <Link
                href={localizePath(`/compare/${compareCanonical.slug}`, locale)}
                className="inline-flex min-h-9 items-center rounded-md bg-board px-4 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink hover:bg-bull"
              >
                {formatMessage(screenMsg.compareSelected, {
                  count: selectedTickers.length,
                })}{" "}
                →
              </Link>
            ) : (
              <span className="inline-flex min-h-9 items-center rounded-md border border-rule bg-surface px-4 font-mono text-xs font-semibold text-muted opacity-70">
                {formatMessage(screenMsg.compareSelected, {
                  count: selectedTickers.length,
                })}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Results Area */}
      {data.rows.length === 0 ? (
        <div className="rounded-md border border-rule bg-surface p-8 text-center">
          <p className="text-sm text-muted">{screenMsg.noFilterMatches}</p>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 inline-flex min-h-10 cursor-pointer items-center rounded-md border border-rule bg-page px-4 text-xs font-semibold text-ink hover:bg-subtle"
            >
              {screenMsg.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div
            className={`space-y-3 md:hidden ${isLoading ? "opacity-60 transition-opacity" : ""}`}
          >
            {data.rows.map((r) => {
              const displayName = cleanCompanyName(r.name) || r.name;
              const verdictMeta = VERDICT_BADGE_META[r.verdict];
              const isSelected = selectedTickers.includes(r.ticker);
              const disableAdd =
                !isSelected && selectedTickers.length >= MAX_COMPARE_TICKERS;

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
                        disabled={disableAdd}
                        onChange={() => toggleCompareTicker(r.ticker)}
                        aria-label={formatMessage(screenMsg.selectForCompare, {
                          ticker: r.ticker,
                        })}
                        className="mt-1.5 h-5 w-5 shrink-0 cursor-pointer rounded border-rule accent-bull disabled:opacity-40"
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
                        <div className="truncate font-mono text-[11px] text-muted">
                          {entityClassMsg[r.entityClass]}
                          {r.exchange ? ` · ${r.exchange}` : ""}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] font-semibold ${verdictMeta.classes}`}
                    >
                      <span aria-hidden="true">{verdictMeta.symbol}</span>
                      <span>{verdictMsg[r.verdict]}</span>
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded border border-rule bg-page/80 px-3 py-2">
                      <div className="font-mono text-[10px] uppercase text-muted">
                        {screenMsg.colRunway}
                      </div>
                      <div className="tabular-nums mt-0.5 font-mono text-sm font-bold text-ink">
                        {formatRunway(r)}
                      </div>
                    </div>
                    <div className="rounded border border-rule bg-page/80 px-3 py-2">
                      <div className="font-mono text-[10px] uppercase text-muted">
                        {screenMsg.colDilution1y}
                      </div>
                      <div className="tabular-nums mt-0.5 font-mono text-sm font-bold text-ink">
                        {formatDilution(r)}
                      </div>
                    </div>
                    <div className="rounded border border-rule bg-page/80 px-3 py-2">
                      <div className="font-mono text-[10px] uppercase text-muted">
                        {screenMsg.colLiquidity}
                      </div>
                      <div className="tabular-nums mt-0.5 font-mono text-sm font-bold text-ink">
                        {formatCompactCurrency(r.totalLiquidityUsd, "USD", locale)}
                      </div>
                    </div>
                    <div className="rounded border border-rule bg-page/80 px-3 py-2">
                      <div className="font-mono text-[10px] uppercase text-muted">
                        {screenMsg.colFcfTtm}
                      </div>
                      <div className="tabular-nums mt-0.5 font-mono text-sm font-bold text-ink">
                        {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                      </div>
                    </div>
                  </div>

                  <details className="group mt-3 border-t border-rule pt-2.5">
                    <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between font-mono text-xs font-semibold text-muted">
                      <span>{screenMsg.moreMetrics}</span>
                      <ChevronDown
                        className="h-4 w-4 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="mt-2.5 space-y-3">
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded border border-rule bg-page/70 p-2">
                          <dt className="text-muted">{screenMsg.colRevenue}</dt>
                          <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                            {formatCompactCurrency(r.revenueTtmUsd, "USD", locale)}
                          </dd>
                        </div>
                        <div className="rounded border border-rule bg-page/70 p-2">
                          <dt className="text-muted">{screenMsg.colDebtCash}</dt>
                          <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                            {r.debtToCashRatio !== null
                              ? `${r.debtToCashRatio.toFixed(2)}x`
                              : "--"}
                          </dd>
                        </div>
                        <div className="rounded border border-rule bg-page/70 p-2">
                          <dt className="text-muted">{screenMsg.sortRevGrowth}</dt>
                          <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                            {formatPercent(r.revenueGrowthYoyPct)}
                          </dd>
                        </div>
                        <div className="rounded border border-rule bg-page/70 p-2">
                          <dt className="text-muted">{screenMsg.colInsiders}</dt>
                          <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                            {r.insiderNetBuy90dUsd !== null &&
                            r.insiderNetBuy90dUsd !== 0
                              ? formatCompactCurrency(
                                  r.insiderNetBuy90dUsd,
                                  "USD",
                                  locale,
                                )
                              : "--"}
                          </dd>
                        </div>
                      </dl>

                      <Link
                        href={localizePath(`/stock/${r.ticker}`, locale)}
                        className="flex min-h-10 w-full items-center justify-center rounded border border-bull-border bg-bull-bg px-4 font-mono text-xs font-semibold text-bull hover:underline"
                      >
                        {screenMsg.viewFullCheck}
                      </Link>
                    </div>
                  </details>
                </article>
              );
            })}
          </div>

          {/* Desktop Sortable Table */}
          <div
            tabIndex={0}
            role="region"
            aria-label={screenMsg.builderTitle}
            className={`hidden overflow-x-auto rounded-md border border-rule bg-surface shadow-xs md:block ${
              isLoading ? "opacity-60 transition-opacity" : ""
            }`}
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{screenMsg.builderTitle}</caption>
              <thead>
                <tr className="border-b border-brass-line/40 bg-board font-mono text-[11px] tracking-wider uppercase text-board-ink">
                  <th scope="col" className="w-10 px-3 py-3.5 text-center">
                    <span className="sr-only">{screenMsg.compareHint}</span>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      filters.sort === "ticker"
                        ? filters.dir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className="font-semibold"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => toggleSort("ticker")}
                      className="flex w-full cursor-pointer items-center gap-1 px-4 py-3.5 text-left hover:text-[#e7c473]"
                    >
                      <span>{screenMsg.colTicker}</span>
                      {filters.sort === "ticker" && (
                        <span aria-hidden="true">
                          {filters.dir === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold">
                    {screenMsg.colCompany}
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold">
                    {screenMsg.colVerdict}
                  </th>
                  {(
                    [
                      ["runway", screenMsg.colRunway],
                      ["dilution", screenMsg.colDilution1y],
                      ["liquidity", screenMsg.colLiquidity],
                      ["fcf", screenMsg.colFcfTtm],
                      ["revenue", screenMsg.colRevenue],
                      ["debtCash", screenMsg.colDebtCash],
                      ["insiderNet", screenMsg.colInsiders],
                    ] as Array<[ScreenerSortKey, string]>
                  ).map(([colKey, colLabel]) => {
                    const active = filters.sort === colKey;
                    return (
                      <th
                        key={colKey}
                        scope="col"
                        aria-sort={
                          active
                            ? filters.dir === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        className="text-right font-semibold"
                      >
                        <button
                          type="button"
                          aria-description="Sortable"
                          onClick={() => toggleSort(colKey)}
                          className="inline-flex w-full cursor-pointer items-center justify-end gap-1 px-4 py-3.5 whitespace-nowrap hover:text-[#e7c473]"
                        >
                          <span>{colLabel}</span>
                          {active && (
                            <span aria-hidden="true">
                              {filters.dir === "asc" ? "↑" : "↓"}
                            </span>
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.rows.map((r) => {
                  const verdictMeta = VERDICT_BADGE_META[r.verdict];
                  const isSelected = selectedTickers.includes(r.ticker);
                  const disableAdd =
                    !isSelected &&
                    selectedTickers.length >= MAX_COMPARE_TICKERS;

                  return (
                    <tr
                      key={r.cik}
                      className={`transition-colors hover:bg-subtle/45 ${
                        isSelected ? "bg-bull-bg/35" : ""
                      }`}
                    >
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={disableAdd}
                          onChange={() => toggleCompareTicker(r.ticker)}
                          aria-label={formatMessage(
                            screenMsg.selectForCompare,
                            { ticker: r.ticker },
                          )}
                          className="h-4 w-4 cursor-pointer rounded border-rule accent-bull disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">
                        <Link
                          href={localizePath(`/stock/${r.ticker}`, locale)}
                          className="text-bull hover:underline"
                        >
                          {r.ticker}
                        </Link>
                      </td>
                      <td className="max-w-[230px] px-4 py-3">
                        <div className="truncate font-medium text-ink">
                          {cleanCompanyName(r.name) || r.name}
                        </div>
                        <div className="truncate font-mono text-[10px] text-muted">
                          {entityClassMsg[r.entityClass]}
                          {r.exchange ? ` · ${r.exchange}` : ""}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${verdictMeta.classes}`}
                        >
                          <span aria-hidden="true">{verdictMeta.symbol}</span>
                          <span>{verdictMsg[r.verdict]}</span>
                        </span>
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {formatRunway(r)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {formatDilution(r)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {formatCompactCurrency(
                          r.totalLiquidityUsd,
                          "USD",
                          locale,
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {formatCompactCurrency(r.fcfTtmUsd, "USD", locale)}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        <div>
                          {formatCompactCurrency(
                            r.revenueTtmUsd,
                            "USD",
                            locale,
                          )}
                        </div>
                        {r.revenueGrowthYoyPct !== null && (
                          <div
                            className={`text-[10px] ${
                              r.revenueGrowthYoyPct >= 0
                                ? "text-bull"
                                : "text-bear"
                            }`}
                          >
                            {formatPercent(r.revenueGrowthYoyPct)}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {r.debtToCashRatio !== null
                          ? `${r.debtToCashRatio.toFixed(2)}x`
                          : "--"}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {r.insiderNetBuy90dUsd !== null &&
                        r.insiderNetBuy90dUsd !== 0 ? (
                          <span
                            className={
                              r.insiderNetBuy90dUsd > 0
                                ? "font-semibold text-bull"
                                : "text-muted"
                            }
                          >
                            {formatCompactCurrency(
                              r.insiderNetBuy90dUsd,
                              "USD",
                              locale,
                            )}
                          </span>
                        ) : (
                          "--"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {data.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-rule bg-surface px-4 py-3 font-mono text-xs">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => {
                  updateFilters((p) => ({
                    ...p,
                    page: Math.max(1, data.page - 1),
                  }));
                  resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded border border-rule bg-page px-3 font-semibold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{screenMsg.prevPage}</span>
              </button>

              <span className="font-semibold text-muted tabular-nums">
                {formatMessage(screenMsg.pageOf, {
                  page: data.page,
                  total: data.totalPages,
                })}
              </span>

              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => {
                  updateFilters((p) => ({
                    ...p,
                    page: Math.min(data.totalPages, data.page + 1),
                  }));
                  resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded border border-rule bg-page px-3 font-semibold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>{screenMsg.nextPage}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
        </div>
      </FinderWorkspace>

      {/* Mobile Bottom Sheet Dialog for Filters */}
      <dialog
        ref={mobileDialogRef}
        aria-label={screenMsg.filtersAndSort}
        onClick={(e) => {
          if (e.target === mobileDialogRef.current) {
            mobileDialogRef.current?.close();
          }
        }}
        className="kk-sheet-dialog"
      >
        <div
          className="flex h-dvh flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) mobileDialogRef.current?.close();
          }}
        >
          <div className="max-h-[88dvh] overflow-y-auto rounded-t-xl border-t-2 border-rule-strong bg-surface px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">
                {screenMsg.filtersAndSort}
              </h2>
              <button
                type="button"
                onClick={() => mobileDialogRef.current?.close()}
                aria-label={screenMsg.applyFilters}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {renderFilterFieldsets("mobile")}

            <div className="mt-5 flex items-center gap-3 border-t border-rule pt-4">
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-rule bg-page px-4 text-sm font-semibold text-ink"
              >
                {screenMsg.resetFilters}
              </button>
              <button
                type="button"
                onClick={() => mobileDialogRef.current?.close()}
                className="inline-flex min-h-11 flex-2 items-center justify-center rounded-md bg-board px-5 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink hover:bg-bull"
              >
                {screenMsg.applyFilters} ({data.totalCount})
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
