"use client";

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { EntityClass, MarginTrend } from "@/db/schema";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import { evaluateHealthMetrics } from "@/lib/health/evaluate";
import { formatMessage } from "@/lib/i18n/format-message";
import {
  formatCompactCurrency,
  formatPercent,
  getLocaleMeta,
  localizePath,
} from "@/lib/i18n/locales";
import type { Messages } from "@/lib/i18n/messages/types";
import { isValidTickerShape } from "@/lib/sec/ticker-shape";
import {
  computeDcfValuation,
  DEFAULT_MANUAL_HEALTH,
  DEFAULT_MANUAL_INPUTS,
  POPULAR_CALCULATOR_TICKERS,
  type CalculatorCompanyPreset,
  type DcfInputs,
} from "@/lib/valuation/dcf";
import { TickerAutocompleteInput } from "@/components/TickerAutocompleteInput";

export interface ValuationCalculatorProps {
  locale: string;
  initialPreset: CalculatorCompanyPreset | null;
  initialErrorTicker?: string | null;
  msg: {
    calculator: Messages["calculator"];
    company: Messages["company"];
    verdict: Messages["verdict"];
    entityClass: Messages["entityClass"];
    warnings: Messages["warnings"];
    compare: Messages["compare"];
  };
}

interface DraftFields {
  baseRevenueM: string;
  revenueGrowthPct: string;
  fcfMarginPct: string;
  discountRatePct: string;
  terminalGrowthPct: string;
  projectionYears: 5 | 10;
  currentPrice: string;
  totalLiquidityM: string;
  totalDebtM: string;
  sharesOutstandingM: string;
  ocfTtmM: string;
  shareDilution1yPct: string;
}

const VERDICT_META: Record<string, { classes: string; symbol: string }> = {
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

const WARNING_MARK: Record<string, { symbol: string; colorClass: string }> = {
  critical: { symbol: "▼", colorClass: "text-bear" },
  warn: { symbol: "▲", colorClass: "text-warn" },
  good: { symbol: "✓", colorClass: "text-bull" },
  info: { symbol: "◆", colorClass: "text-brass" },
};

function presetToDrafts(
  inputs: DcfInputs,
  ocfTtmM: number | null,
  shareDilution1yPct: number | null,
): DraftFields {
  return {
    baseRevenueM: String(inputs.baseRevenueM),
    revenueGrowthPct: String(inputs.revenueGrowthPct),
    fcfMarginPct: String(inputs.fcfMarginPct),
    discountRatePct: String(inputs.discountRatePct),
    terminalGrowthPct: String(inputs.terminalGrowthPct),
    projectionYears: inputs.projectionYears,
    currentPrice:
      inputs.currentPrice !== null ? String(inputs.currentPrice) : "",
    totalLiquidityM: String(inputs.totalLiquidityM),
    totalDebtM: String(inputs.totalDebtM),
    sharesOutstandingM: String(inputs.sharesOutstandingM),
    ocfTtmM: ocfTtmM !== null ? String(ocfTtmM) : "",
    shareDilution1yPct:
      shareDilution1yPct !== null ? String(Math.round(shareDilution1yPct * 10) / 10) : "",
  };
}

function parseFinite(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function formatPerShare(
  val: number | null | undefined,
  currency: string,
  locale: string,
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "--";
  const { intlCode } = getLocaleMeta(locale);
  const sym = currency === "USD" ? "$" : `${currency} `;
  const sign = val < 0 ? "-" : "";
  const formatted = new Intl.NumberFormat(intlCode, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(val));
  return `${sign}${sym}${formatted}`;
}

function clampSlider(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function ValuationCalculator({
  locale,
  initialPreset,
  initialErrorTicker = null,
  msg,
}: ValuationCalculatorProps) {
  const baseId = useId();
  const abortRef = useRef<AbortController | null>(null);

  const [loadedPreset, setLoadedPreset] =
    useState<CalculatorCompanyPreset | null>(initialPreset);
  const [tickerQuery, setTickerQuery] = useState(
    initialPreset?.ticker ?? initialErrorTicker ?? "",
  );
  const [isLoadingTicker, setIsLoadingTicker] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(() =>
    initialErrorTicker
      ? formatMessage(msg.calculator.loadErrorNotFound, {
          ticker: initialErrorTicker.toUpperCase(),
        })
      : null,
  );
  const [statusMessage, setStatusMessage] = useState("");

  const [drafts, setDrafts] = useState<DraftFields>(() =>
    initialPreset
      ? presetToDrafts(
          initialPreset.inputs,
          initialPreset.health.ocfTtmM,
          initialPreset.health.shareDilution1yPct,
        )
      : presetToDrafts(
          DEFAULT_MANUAL_INPUTS,
          DEFAULT_MANUAL_HEALTH.ocfTtmM,
          DEFAULT_MANUAL_HEALTH.shareDilution1yPct,
        ),
  );

  const currency = loadedPreset?.currency || "USD";
  const entityClass: EntityClass = loadedPreset?.entityClass ?? "operating";

  const parsedInputs: DcfInputs = useMemo(() => {
    return {
      baseRevenueM: parseFinite(drafts.baseRevenueM) ?? NaN,
      revenueGrowthPct: parseFinite(drafts.revenueGrowthPct) ?? 0,
      fcfMarginPct: parseFinite(drafts.fcfMarginPct) ?? 0,
      discountRatePct: parseFinite(drafts.discountRatePct) ?? NaN,
      terminalGrowthPct: parseFinite(drafts.terminalGrowthPct) ?? NaN,
      projectionYears: drafts.projectionYears,
      totalLiquidityM: parseFinite(drafts.totalLiquidityM) ?? 0,
      totalDebtM: parseFinite(drafts.totalDebtM) ?? 0,
      sharesOutstandingM: parseFinite(drafts.sharesOutstandingM) ?? NaN,
      currentPrice: parseFinite(drafts.currentPrice),
    };
  }, [drafts]);

  const dcfResult = useMemo(
    () => computeDcfValuation(parsedInputs),
    [parsedInputs],
  );

  const parsedOcfM = parseFinite(drafts.ocfTtmM);
  const parsedDilutionPct = parseFinite(drafts.shareDilution1yPct);

  const healthMeta = loadedPreset?.health ?? DEFAULT_MANUAL_HEALTH;
  const healthEval = useMemo(() => {
    const liqNative = (parseFinite(drafts.totalLiquidityM) ?? 0) * 1_000_000;
    const debtNative = (parseFinite(drafts.totalDebtM) ?? 0) * 1_000_000;
    const ocfNative = parsedOcfM !== null ? parsedOcfM * 1_000_000 : null;
    const marginTrend: MarginTrend = loadedPreset
      ? healthMeta.marginTrend
      : "stable";

    return evaluateHealthMetrics({
      entityClass,
      totalLiquidityNative: liqNative,
      latestDebtNative: debtNative,
      ocfTtmNative: ocfNative,
      fxRatePerUsd: 1,
      shareDilution1yPct: parsedDilutionPct,
      possibleReverseSplit: loadedPreset ? healthMeta.possibleReverseSplit : false,
      offeringFilings12m: loadedPreset ? healthMeta.offeringFilings12m : 0,
      marginTrend,
      insiderBuyCount90d: loadedPreset ? healthMeta.insiderBuyCount90d : 0,
      insiderSellCount90d: loadedPreset ? healthMeta.insiderSellCount90d : 0,
      insiderNetBuy90dUsd: loadedPreset ? healthMeta.insiderNetBuy90dUsd : null,
    });
  }, [
    drafts.totalLiquidityM,
    drafts.totalDebtM,
    parsedOcfM,
    parsedDilutionPct,
    entityClass,
    loadedPreset,
    healthMeta,
  ]);

  function updateUrlTicker(ticker: string | null) {
    if (typeof window === "undefined") return;
    const base = localizePath("/calculator", locale);
    const nextUrl = ticker ? `${base}?ticker=${encodeURIComponent(ticker)}` : base;
    window.history.replaceState(null, "", nextUrl);
  }

  async function loadTicker(raw: string) {
    const clean = raw.trim().toUpperCase();
    if (!clean || !isValidTickerShape(clean)) {
      setLoadError(msg.calculator.loadErrorInvalid);
      setStatusMessage(msg.calculator.loadErrorInvalid);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingTicker(true);
    setLoadError(null);

    try {
      const res = await fetch(
        `/api/calculator/${encodeURIComponent(clean)}`,
        { signal: controller.signal },
      );
      if (!res.ok) {
        const errText = formatMessage(msg.calculator.loadErrorNotFound, {
          ticker: clean,
        });
        setLoadError(errText);
        setStatusMessage(errText);
        return;
      }
      const preset = (await res.json()) as CalculatorCompanyPreset;
      if (controller.signal.aborted) return;

      setLoadedPreset(preset);
      setTickerQuery(preset.ticker);
      setDrafts(
        presetToDrafts(
          preset.inputs,
          preset.health.ocfTtmM,
          preset.health.shareDilution1yPct,
        ),
      );
      updateUrlTicker(preset.ticker);
      const bannerText = formatMessage(msg.calculator.loadedBanner, {
        ticker: preset.ticker,
        name: cleanCompanyName(preset.name) || preset.name,
        currency: preset.currency,
        date: preset.latestPeriodEnd ?? "--",
      });
      setStatusMessage(bannerText);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      const errText = formatMessage(msg.calculator.loadErrorNotFound, {
        ticker: clean,
      });
      setLoadError(errText);
      setStatusMessage(errText);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingTicker(false);
      }
    }
  }

  function handleResetOrManual(clearPreset: boolean) {
    setLoadError(null);
    if (clearPreset || !loadedPreset) {
      setLoadedPreset(null);
      setTickerQuery("");
      setDrafts(
        presetToDrafts(
          DEFAULT_MANUAL_INPUTS,
          DEFAULT_MANUAL_HEALTH.ocfTtmM,
          DEFAULT_MANUAL_HEALTH.shareDilution1yPct,
        ),
      );
      updateUrlTicker(null);
      setStatusMessage(msg.calculator.manualBanner);
    } else {
      setDrafts(
        presetToDrafts(
          loadedPreset.inputs,
          loadedPreset.health.ocfTtmM,
          loadedPreset.health.shareDilution1yPct,
        ),
      );
      setStatusMessage(
        formatMessage(msg.calculator.loadedBanner, {
          ticker: loadedPreset.ticker,
          name: cleanCompanyName(loadedPreset.name) || loadedPreset.name,
          currency: loadedPreset.currency,
          date: loadedPreset.latestPeriodEnd ?? "--",
        }),
      );
    }
  }

  function setDraft<K extends keyof DraftFields>(key: K, val: DraftFields[K]) {
    setDrafts((prev) => ({ ...prev, [key]: val }));
  }

  const revenueInvalid =
    !dcfResult.valid && dcfResult.error === "invalid_revenue";
  const sharesInvalid =
    !dcfResult.valid && dcfResult.error === "invalid_shares";
  const discountInvalid =
    !dcfResult.valid && dcfResult.error === "discount_le_terminal";

  const verdictMeta = VERDICT_META[healthEval.verdict] ?? VERDICT_META.watch;

  const runwayDisplay =
    entityClass === "spac" || entityClass === "financial"
      ? msg.company.notApplicableSector
      : healthEval.isCashFlowPositive
        ? msg.company.cashFlowPositive
        : healthEval.cashRunwayMonths !== null
          ? `${healthEval.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`
          : "--";

  const dilutionDisplay =
    loadedPreset && healthMeta.possibleReverseSplit
      ? msg.company.reverseSplitFlag
      : formatPercent(parsedDilutionPct);

  const liqNative = (parseFinite(drafts.totalLiquidityM) ?? 0) * 1_000_000;
  const debtNative = (parseFinite(drafts.totalDebtM) ?? 0) * 1_000_000;
  const netCashNative = liqNative - debtNative;

  const ids = {
    tickerLoader: `${baseId}-ticker`,
    loaderHeading: `${baseId}-loader-heading`,
    dcfFormHeading: `${baseId}-dcf-heading`,
    baseRevenue: `${baseId}-rev`,
    baseRevenueErr: `${baseId}-rev-err`,
    baseRevenueHint: `${baseId}-rev-hint`,
    revGrowth: `${baseId}-growth`,
    revGrowthHint: `${baseId}-growth-hint`,
    fcfMargin: `${baseId}-margin`,
    fcfMarginHint: `${baseId}-margin-hint`,
    discountRate: `${baseId}-wacc`,
    discountRateHint: `${baseId}-wacc-hint`,
    terminalGrowth: `${baseId}-term`,
    terminalGrowthHint: `${baseId}-term-hint`,
    rateErr: `${baseId}-rate-err`,
    horizon5: `${baseId}-h5`,
    horizon10: `${baseId}-h10`,
    currentPrice: `${baseId}-price`,
    currentPriceHint: `${baseId}-price-hint`,
    liquidity: `${baseId}-cash`,
    debt: `${baseId}-debt`,
    shares: `${baseId}-shares`,
    sharesErr: `${baseId}-shares-err`,
    ocf: `${baseId}-ocf`,
    dilution: `${baseId}-dilution`,
  };

  const trailingRevGrowthDisplay = loadedPreset
    ? formatPercent(loadedPreset.reference.trailingRevGrowthPct)
    : "--";
  const trailingMarginDisplay = loadedPreset
    ? formatPercent(loadedPreset.reference.trailingFcfMarginPct, false)
    : "--";

  const priceDifferenceBadge = (() => {
    if (!dcfResult.valid || dcfResult.upsidePct === null) return null;
    if (dcfResult.upsidePct >= 5) {
      return {
        label: msg.calculator.undervaluedBadge,
        symbol: "▲",
        classes: "border-bull-border bg-bull-bg text-bull",
      };
    }
    if (dcfResult.upsidePct <= -5) {
      return {
        label: msg.calculator.overvaluedBadge,
        symbol: "▼",
        classes: "border-bear-border bg-bear-bg text-bear",
      };
    }
    return {
      label: msg.calculator.fairlyValuedBadge,
      symbol: "●",
      classes: "border-warn-border bg-warn-bg text-warn",
    };
  })();

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Discrete status region for ticker loads / resets only */}
      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>

      {/* Ticker Loader Bar */}
      <section
        aria-labelledby={ids.loaderHeading}
        className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <h2
            id={ids.loaderHeading}
            className="font-mono text-xs font-semibold tracking-[0.12em] uppercase text-brass"
          >
            {msg.calculator.tickerLoaderLabel}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {loadedPreset && (
              <button
                type="button"
                onClick={() => handleResetOrManual(false)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded border border-rule bg-page px-3 py-1.5 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:text-bull"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{msg.calculator.resetDefaults}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleResetOrManual(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded border border-rule bg-page px-3 py-1.5 font-mono text-xs font-semibold text-ink transition-colors hover:border-brass hover:text-brass"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{msg.calculator.manualMode}</span>
            </button>
          </div>
        </div>

        <search>
          <form
            aria-labelledby={ids.loaderHeading}
            onSubmit={(e) => {
              e.preventDefault();
              void loadTicker(tickerQuery);
            }}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch"
            {...({
              toolname: "load_stock_for_dcf",
              tooldescription:
                "Load a U.S. public company's latest reported revenue, cash, debt, and share count into the DCF valuation calculator.",
            } as Record<string, string>)}
          >
            <div className="flex-1">
              <label htmlFor={ids.tickerLoader} className="sr-only">
                {msg.calculator.tickerLoaderLabel}
              </label>
              <TickerAutocompleteInput
                id={ids.tickerLoader}
                name="ticker"
                value={tickerQuery}
                onChange={(val) => {
                  setTickerQuery(val);
                  if (loadError) setLoadError(null);
                }}
                onSelectTicker={(sym) => {
                  void loadTicker(sym);
                }}
                placeholder={msg.calculator.tickerPlaceholder}
                ariaInvalid={Boolean(loadError)}
                clearLabel={msg.compare.clearRecent}
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingTicker}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-md bg-bull px-5 py-2.5 font-mono text-xs font-bold tracking-wider uppercase text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isLoadingTicker
                ? msg.calculator.loadingTicker
                : msg.calculator.loadTicker}
            </button>
          </form>
        </search>

        {/* Quick Preset Tickers */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-wider uppercase text-muted">
            {msg.calculator.popularTickers}:
          </span>
          {POPULAR_CALCULATOR_TICKERS.map((sym) => {
            const active = loadedPreset?.ticker === sym;
            return (
              <button
                key={sym}
                type="button"
                onClick={() => void loadTicker(sym)}
                aria-pressed={active}
                className={`inline-flex min-h-9 cursor-pointer items-center rounded border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                  active
                    ? "border-bull bg-bull-bg text-bull"
                    : "border-rule bg-page text-ink hover:border-bull hover:text-bull"
                }`}
              >
                {sym}
              </button>
            );
          })}
        </div>

        {loadError && (
          <p
            role="alert"
            className="mt-3 rounded border border-bear-border bg-bear-bg px-3.5 py-2.5 text-xs font-medium text-bear"
          >
            {loadError}
          </p>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 text-xs text-muted">
          <span>
            {loadedPreset
              ? formatMessage(msg.calculator.loadedBanner, {
                  ticker: loadedPreset.ticker,
                  name: cleanCompanyName(loadedPreset.name) || loadedPreset.name,
                  currency: loadedPreset.currency,
                  date: loadedPreset.latestPeriodEnd ?? "--",
                })
              : msg.calculator.manualBanner}
          </span>
          {loadedPreset && (
            <Link
              href={localizePath(`/stock/${loadedPreset.ticker}`, locale)}
              className="font-mono font-semibold text-bull hover:underline"
            >
              {formatMessage(msg.calculator.viewFullStockReport, {
                ticker: loadedPreset.ticker,
              })}
            </Link>
          )}
        </div>

        {loadedPreset &&
          (loadedPreset.entityClass === "financial" ||
            loadedPreset.entityClass === "spac") && (
            <p className="mt-3 rounded border border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs text-warn">
              {msg.calculator.sectorWarningNote}
            </p>
          )}
      </section>

      {/* Main Two-Column Calculator Grid */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Inputs Form */}
        <form
          aria-labelledby={ids.dcfFormHeading}
          onSubmit={(e) => e.preventDefault()}
          className="space-y-6 lg:col-span-5"
        >
          <h2 id={ids.dcfFormHeading} className="sr-only">
            {msg.calculator.heading}
          </h2>

          {/* Fieldset 1: Valuation Assumptions */}
          <fieldset className="space-y-4 rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-6">
            <legend className="px-1 font-mono text-xs font-bold tracking-[0.12em] uppercase text-brass">
              {msg.calculator.assumptionsLegend}
            </legend>

            {/* Base TTM Revenue */}
            <div className="space-y-1.5">
              <label
                htmlFor={ids.baseRevenue}
                className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink"
              >
                <span>{msg.calculator.baseRevenueLabel}</span>
                <span className="font-mono text-xs font-normal text-muted">
                  {currency} ({msg.calculator.millionsSuffix})
                </span>
              </label>
              <p id={ids.baseRevenueHint} className="text-xs text-muted">
                {formatMessage(msg.calculator.baseRevenueHint, { currency })}
              </p>
              <input
                id={ids.baseRevenue}
                name="baseRevenueM"
                type="text"
                inputMode="decimal"
                value={drafts.baseRevenueM}
                onChange={(e) => setDraft("baseRevenueM", e.target.value)}
                aria-invalid={revenueInvalid || undefined}
                aria-describedby={
                  revenueInvalid
                    ? `${ids.baseRevenueHint} ${ids.baseRevenueErr}`
                    : ids.baseRevenueHint
                }
                className={`tabular-nums min-h-11 w-full rounded-md border bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm ${
                  revenueInvalid ? "border-bear" : "border-rule"
                }`}
              />
              {revenueInvalid && (
                <p id={ids.baseRevenueErr} className="text-xs font-medium text-bear">
                  {msg.calculator.errorInvalidRevenue}
                </p>
              )}
            </div>

            {/* Annual Revenue Growth (%) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={ids.revGrowth}
                  className="text-sm font-semibold text-ink"
                >
                  {msg.calculator.revenueGrowthLabel} (%)
                </label>
                <input
                  id={ids.revGrowth}
                  name="revenueGrowthPct"
                  type="text"
                  inputMode="decimal"
                  value={drafts.revenueGrowthPct}
                  onChange={(e) => setDraft("revenueGrowthPct", e.target.value)}
                  aria-describedby={ids.revGrowthHint}
                  className="tabular-nums min-h-10 w-24 rounded-md border border-rule bg-page px-2.5 py-1.5 text-right font-mono text-base font-semibold text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>
              <input
                type="range"
                min={-20}
                max={45}
                step={0.5}
                aria-label={`${msg.calculator.revenueGrowthLabel} (%)`}
                value={clampSlider(parseFinite(drafts.revenueGrowthPct) ?? 0, -20, 45)}
                onChange={(e) => setDraft("revenueGrowthPct", e.target.value)}
                className="h-6 w-full cursor-pointer accent-bull"
              />
              <p id={ids.revGrowthHint} className="text-xs text-muted">
                {formatMessage(msg.calculator.revenueGrowthHint, {
                  val: trailingRevGrowthDisplay,
                })}
              </p>
            </div>

            {/* Target FCF Margin (%) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={ids.fcfMargin}
                  className="text-sm font-semibold text-ink"
                >
                  {msg.calculator.fcfMarginLabel} (%)
                </label>
                <input
                  id={ids.fcfMargin}
                  name="fcfMarginPct"
                  type="text"
                  inputMode="decimal"
                  value={drafts.fcfMarginPct}
                  onChange={(e) => setDraft("fcfMarginPct", e.target.value)}
                  aria-describedby={ids.fcfMarginHint}
                  className="tabular-nums min-h-10 w-24 rounded-md border border-rule bg-page px-2.5 py-1.5 text-right font-mono text-base font-semibold text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>
              <input
                type="range"
                min={-50}
                max={75}
                step={0.5}
                aria-label={`${msg.calculator.fcfMarginLabel} (%)`}
                value={clampSlider(parseFinite(drafts.fcfMarginPct) ?? 0, -50, 75)}
                onChange={(e) => setDraft("fcfMarginPct", e.target.value)}
                className="h-6 w-full cursor-pointer accent-bull"
              />
              <p id={ids.fcfMarginHint} className="text-xs text-muted">
                {formatMessage(msg.calculator.fcfMarginHint, {
                  val: trailingMarginDisplay,
                })}
              </p>
            </div>

            {/* Discount Rate (WACC %) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={ids.discountRate}
                  className="text-sm font-semibold text-ink"
                >
                  {msg.calculator.discountRateLabel} (%)
                </label>
                <input
                  id={ids.discountRate}
                  name="discountRatePct"
                  type="text"
                  inputMode="decimal"
                  value={drafts.discountRatePct}
                  onChange={(e) => setDraft("discountRatePct", e.target.value)}
                  aria-invalid={discountInvalid || undefined}
                  aria-describedby={
                    discountInvalid
                      ? `${ids.discountRateHint} ${ids.rateErr}`
                      : ids.discountRateHint
                  }
                  className={`tabular-nums min-h-10 w-24 rounded-md border bg-page px-2.5 py-1.5 text-right font-mono text-base font-semibold text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm ${
                    discountInvalid ? "border-bear" : "border-rule"
                  }`}
                />
              </div>
              <input
                type="range"
                min={4}
                max={22}
                step={0.5}
                aria-label={`${msg.calculator.discountRateLabel} (%)`}
                value={clampSlider(parseFinite(drafts.discountRatePct) ?? 10, 4, 22)}
                onChange={(e) => setDraft("discountRatePct", e.target.value)}
                className="h-6 w-full cursor-pointer accent-bull"
              />
              <p id={ids.discountRateHint} className="text-xs text-muted">
                {msg.calculator.discountRateHint}
              </p>
            </div>

            {/* Terminal Growth Rate (%) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={ids.terminalGrowth}
                  className="text-sm font-semibold text-ink"
                >
                  {msg.calculator.terminalGrowthLabel} (%)
                </label>
                <input
                  id={ids.terminalGrowth}
                  name="terminalGrowthPct"
                  type="text"
                  inputMode="decimal"
                  value={drafts.terminalGrowthPct}
                  onChange={(e) => setDraft("terminalGrowthPct", e.target.value)}
                  aria-invalid={discountInvalid || undefined}
                  aria-describedby={
                    discountInvalid
                      ? `${ids.terminalGrowthHint} ${ids.rateErr}`
                      : ids.terminalGrowthHint
                  }
                  className={`tabular-nums min-h-10 w-24 rounded-md border bg-page px-2.5 py-1.5 text-right font-mono text-base font-semibold text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm ${
                    discountInvalid ? "border-bear" : "border-rule"
                  }`}
                />
              </div>
              <input
                type="range"
                min={0}
                max={6}
                step={0.25}
                aria-label={`${msg.calculator.terminalGrowthLabel} (%)`}
                value={clampSlider(parseFinite(drafts.terminalGrowthPct) ?? 2.5, 0, 6)}
                onChange={(e) => setDraft("terminalGrowthPct", e.target.value)}
                className="h-6 w-full cursor-pointer accent-bull"
              />
              <p id={ids.terminalGrowthHint} className="text-xs text-muted">
                {msg.calculator.terminalGrowthHint}
              </p>
              {discountInvalid && (
                <p id={ids.rateErr} className="text-xs font-medium text-bear">
                  {msg.calculator.errorDiscountLeTerminal}
                </p>
              )}
            </div>

            {/* Projection Horizon Radio Group */}
            <fieldset className="space-y-2 border-t border-rule pt-3">
              <legend className="text-sm font-semibold text-ink">
                {msg.calculator.horizonLabel}
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                <label
                  htmlFor={ids.horizon5}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 font-mono text-xs font-semibold transition-colors ${
                    drafts.projectionYears === 5
                      ? "border-bull bg-bull-bg text-bull"
                      : "border-rule bg-page text-ink hover:bg-subtle"
                  }`}
                >
                  <input
                    id={ids.horizon5}
                    type="radio"
                    name="projectionYears"
                    value="5"
                    checked={drafts.projectionYears === 5}
                    onChange={() => setDraft("projectionYears", 5)}
                    className="accent-bull"
                  />
                  <span>{msg.calculator.horizon5y}</span>
                </label>
                <label
                  htmlFor={ids.horizon10}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 font-mono text-xs font-semibold transition-colors ${
                    drafts.projectionYears === 10
                      ? "border-bull bg-bull-bg text-bull"
                      : "border-rule bg-page text-ink hover:bg-subtle"
                  }`}
                >
                  <input
                    id={ids.horizon10}
                    type="radio"
                    name="projectionYears"
                    value="10"
                    checked={drafts.projectionYears === 10}
                    onChange={() => setDraft("projectionYears", 10)}
                    className="accent-bull"
                  />
                  <span>{msg.calculator.horizon10y}</span>
                </label>
              </div>
            </fieldset>

            {/* Optional Current Share Price */}
            <div className="space-y-1.5 border-t border-rule pt-3">
              <label
                htmlFor={ids.currentPrice}
                className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink"
              >
                <span>{msg.calculator.currentPriceLabel}</span>
                <span className="font-mono text-xs font-normal text-muted">
                  {currency}
                </span>
              </label>
              <p id={ids.currentPriceHint} className="text-xs text-muted">
                {msg.calculator.currentPriceHint}
              </p>
              <input
                id={ids.currentPrice}
                name="currentPrice"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 185.00"
                value={drafts.currentPrice}
                onChange={(e) => setDraft("currentPrice", e.target.value)}
                aria-describedby={ids.currentPriceHint}
                className="tabular-nums min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 font-mono text-base text-ink placeholder:text-muted/60 focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
              />
            </div>
          </fieldset>

          {/* Fieldset 2: Balance Sheet & Health Inputs */}
          <fieldset className="space-y-4 rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-6">
            <legend className="px-1 font-mono text-xs font-bold tracking-[0.12em] uppercase text-brass">
              {msg.calculator.balanceSheetLegend}
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={ids.liquidity}
                  className="block text-xs font-semibold text-ink"
                >
                  {msg.calculator.liquidityLabel} ({currency}{" "}
                  {msg.calculator.millionsSuffix})
                </label>
                <input
                  id={ids.liquidity}
                  name="totalLiquidityM"
                  type="text"
                  inputMode="decimal"
                  value={drafts.totalLiquidityM}
                  onChange={(e) => setDraft("totalLiquidityM", e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={ids.debt}
                  className="block text-xs font-semibold text-ink"
                >
                  {msg.calculator.debtLabel} ({currency}{" "}
                  {msg.calculator.millionsSuffix})
                </label>
                <input
                  id={ids.debt}
                  name="totalDebtM"
                  type="text"
                  inputMode="decimal"
                  value={drafts.totalDebtM}
                  onChange={(e) => setDraft("totalDebtM", e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={ids.shares}
                className="block text-xs font-semibold text-ink"
              >
                {msg.calculator.sharesLabel} ({msg.calculator.millionsSuffix})
              </label>
              <input
                id={ids.shares}
                name="sharesOutstandingM"
                type="text"
                inputMode="decimal"
                value={drafts.sharesOutstandingM}
                onChange={(e) => setDraft("sharesOutstandingM", e.target.value)}
                aria-invalid={sharesInvalid || undefined}
                aria-describedby={sharesInvalid ? ids.sharesErr : undefined}
                className={`tabular-nums min-h-11 w-full rounded-md border bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm ${
                  sharesInvalid ? "border-bear" : "border-rule"
                }`}
              />
              {sharesInvalid && (
                <p id={ids.sharesErr} className="text-xs font-medium text-bear">
                  {msg.calculator.errorInvalidShares}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={ids.ocf}
                  className="block text-xs font-semibold text-ink"
                >
                  {msg.calculator.ocfLabel} ({currency}{" "}
                  {msg.calculator.millionsSuffix})
                </label>
                <input
                  id={ids.ocf}
                  name="ocfTtmM"
                  type="text"
                  inputMode="decimal"
                  value={drafts.ocfTtmM}
                  onChange={(e) => setDraft("ocfTtmM", e.target.value)}
                  className="tabular-nums min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={ids.dilution}
                  className="block text-xs font-semibold text-ink"
                >
                  {msg.calculator.dilutionLabel}
                </label>
                <input
                  id={ids.dilution}
                  name="shareDilution1yPct"
                  type="text"
                  inputMode="decimal"
                  value={drafts.shareDilution1yPct}
                  onChange={(e) =>
                    setDraft("shareDilution1yPct", e.target.value)
                  }
                  className="tabular-nums min-h-11 w-full rounded-md border border-rule bg-page px-3 py-2 font-mono text-base text-ink focus:border-bull focus:bg-surface focus:outline-2 focus:outline-offset-1 focus:outline-bull sm:text-sm"
                />
              </div>
            </div>
          </fieldset>
        </form>

        {/* Right Column: Live Valuation Output & Health Check */}
        <div className="space-y-6 lg:col-span-7">
          {/* Intrinsic Value Board */}
          <section className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brass-line/40 bg-board px-4 py-4 text-board-ink sm:px-6">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-board-ink sm:text-2xl">
                  {msg.calculator.resultTitle}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-board-ink/75">
                  {loadedPreset
                    ? `${loadedPreset.ticker} • ${currency}`
                    : `${msg.calculator.manualMode} • ${currency}`}
                  {" • "}
                  {drafts.projectionYears === 10
                    ? msg.calculator.horizon10y
                    : msg.calculator.horizon5y}
                </p>
              </div>
              {priceDifferenceBadge && (
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-3 py-1 font-mono text-xs font-bold tracking-wider uppercase ${priceDifferenceBadge.classes}`}
                >
                  <span aria-hidden="true">{priceDifferenceBadge.symbol}</span>
                  <span>{priceDifferenceBadge.label}</span>
                </span>
              )}
            </div>

            <div className="p-4 sm:p-6">
              {!dcfResult.valid ? (
                <div
                  role="alert"
                  className="rounded-md border border-bear-border bg-bear-bg p-4 text-sm font-medium text-bear"
                >
                  {dcfResult.error === "invalid_revenue"
                    ? msg.calculator.errorInvalidRevenue
                    : dcfResult.error === "invalid_shares"
                      ? msg.calculator.errorInvalidShares
                      : msg.calculator.errorDiscountLeTerminal}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
                    <div>
                      <div className="font-mono text-[11px] font-semibold tracking-[0.1em] uppercase text-muted">
                        {msg.calculator.intrinsicPerShare}
                      </div>
                      <output
                        htmlFor={`${ids.baseRevenue} ${ids.revGrowth} ${ids.fcfMargin} ${ids.discountRate} ${ids.terminalGrowth} ${ids.liquidity} ${ids.debt} ${ids.shares}`}
                        className="tabular-nums mt-1 block font-mono text-4xl font-bold tracking-tight text-ink sm:text-5xl"
                      >
                        {formatPerShare(
                          dcfResult.intrinsicValuePerShare,
                          currency,
                          locale,
                        )}
                      </output>
                    </div>

                    {dcfResult.upsidePct !== null && (
                      <div className="flex flex-wrap gap-4">
                        <div className="rounded border border-rule bg-subtle/60 px-3.5 py-2">
                          <div className="font-mono text-[10px] font-semibold tracking-wider uppercase text-muted">
                            {dcfResult.upsidePct >= 0
                              ? msg.calculator.upsideLabel
                              : msg.calculator.downsideLabel}
                          </div>
                          <div
                            className={`tabular-nums mt-0.5 font-mono text-lg font-bold ${
                              dcfResult.upsidePct >= 0 ? "market-up" : "market-down"
                            }`}
                          >
                            {formatPercent(dcfResult.upsidePct)}
                          </div>
                        </div>

                        {dcfResult.marginOfSafetyPct !== null && (
                          <div className="rounded border border-rule bg-subtle/60 px-3.5 py-2">
                            <div className="font-mono text-[10px] font-semibold tracking-wider uppercase text-muted">
                              {msg.calculator.marginOfSafetyLabel}
                            </div>
                            <div
                              className={`tabular-nums mt-0.5 font-mono text-lg font-bold ${
                                dcfResult.marginOfSafetyPct >= 0
                                  ? "text-bull"
                                  : "text-bear"
                              }`}
                            >
                              {formatPercent(dcfResult.marginOfSafetyPct)}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Valuation Bridge Split-Flap Cards */}
                  <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
                    <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3 sm:p-4">
                      <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                        {msg.calculator.enterpriseValueLabel}
                      </div>
                      <div className="tabular-nums relative z-10 mt-1 font-mono text-base font-bold text-ink sm:text-lg">
                        {formatCompactCurrency(
                          dcfResult.enterpriseValueM * 1_000_000,
                          currency,
                          locale,
                        )}
                      </div>
                    </div>

                    <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3 sm:p-4">
                      <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                        {msg.calculator.pvCashFlowsLabel}
                      </div>
                      <div className="tabular-nums relative z-10 mt-1 font-mono text-base font-bold text-ink sm:text-lg">
                        {formatCompactCurrency(
                          dcfResult.sumPvFcfM * 1_000_000,
                          currency,
                          locale,
                        )}
                      </div>
                    </div>

                    <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3 sm:p-4">
                      <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                        {msg.calculator.pvTerminalLabel}
                      </div>
                      <div className="tabular-nums relative z-10 mt-1 font-mono text-base font-bold text-ink sm:text-lg">
                        {formatCompactCurrency(
                          dcfResult.pvTerminalValueM * 1_000_000,
                          currency,
                          locale,
                        )}
                      </div>
                      {dcfResult.terminalShareOfEvPct !== null && (
                        <div className="tabular-nums relative z-10 mt-0.5 font-mono text-[11px] text-muted">
                          {dcfResult.terminalShareOfEvPct.toFixed(1)}%{" "}
                          {msg.calculator.terminalShareLabel}
                        </div>
                      )}
                    </div>

                    <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3 sm:p-4">
                      <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                        {msg.calculator.netCashLabel}
                      </div>
                      <div
                        className={`tabular-nums relative z-10 mt-1 font-mono text-base font-bold sm:text-lg ${
                          dcfResult.netCashM >= 0 ? "text-bull" : "text-bear"
                        }`}
                      >
                        {formatCompactCurrency(
                          dcfResult.netCashM * 1_000_000,
                          currency,
                          locale,
                        )}
                      </div>
                    </div>

                    <div className="kk-split-flap col-span-2 rounded-md border border-rule bg-subtle/55 p-3 sm:col-span-2 sm:p-4">
                      <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                        {msg.calculator.equityValueLabel}
                      </div>
                      <div className="tabular-nums relative z-10 mt-1 font-mono text-base font-bold text-ink sm:text-lg">
                        {formatCompactCurrency(
                          dcfResult.equityValueM * 1_000_000,
                          currency,
                          locale,
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="mt-4 border-t border-rule pt-3 text-xs">
                <Link
                  href={localizePath("/methodology#valuation-model", locale)}
                  className="font-mono font-semibold text-bull hover:underline"
                >
                  {msg.calculator.methodologyLink}
                </Link>
              </div>
            </div>
          </section>

          {/* Health Indicators Panel (matching per-stock HealthCheckCard) */}
          <section className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
                  {msg.calculator.healthSectionTitle}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-board-ink/75">
                  {msg.entityClass[entityClass]}
                  {loadedPreset?.sicDescription
                    ? ` • ${loadedPreset.sicDescription}`
                    : ""}
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-3 py-1 font-mono text-xs font-bold tracking-wider uppercase ${verdictMeta.classes}`}
              >
                <span aria-hidden="true">{verdictMeta.symbol}</span>
                <span>{msg.verdict[healthEval.verdict]}</span>
              </span>
            </div>

            <div className="p-4 sm:p-6">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                {/* Cash Runway */}
                <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-4">
                  <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                    {msg.company.cashRunway}
                  </div>
                  <div className="tabular-nums relative z-10 mt-1.5 font-mono text-base leading-tight font-bold text-ink sm:text-xl">
                    {runwayDisplay}
                  </div>
                </div>

                {/* Share Dilution */}
                <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-4">
                  <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                    {msg.company.shareDilution1y}
                  </div>
                  <div className="tabular-nums relative z-10 mt-1.5 font-mono text-base leading-tight font-bold text-ink sm:text-xl">
                    {dilutionDisplay}
                  </div>
                  {loadedPreset && (
                    <div className="tabular-nums relative z-10 mt-1 font-mono text-[11px] text-muted">
                      {msg.company.offeringFilings12m}:{" "}
                      {healthMeta.offeringFilings12m}
                    </div>
                  )}
                </div>

                {/* Debt vs Cash */}
                <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-4">
                  <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                    {msg.company.debtVsCash}
                  </div>
                  <div className="tabular-nums relative z-10 mt-1.5 font-mono text-base leading-tight font-bold text-ink sm:text-xl">
                    {healthEval.debtToCashRatio !== null
                      ? `${healthEval.debtToCashRatio.toFixed(2)}x`
                      : "--"}
                  </div>
                  <div className="tabular-nums relative z-10 mt-1 font-mono text-[11px] text-muted">
                    {formatMessage(msg.company.debtBreakdown, {
                      debt: formatCompactCurrency(debtNative, currency, locale),
                      netCash: formatCompactCurrency(
                        netCashNative,
                        currency,
                        locale,
                      ),
                    })}
                  </div>
                </div>

                {/* Insider Conviction */}
                <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-4">
                  <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                    {msg.calculator.insiderConvictionTitle}
                  </div>
                  {loadedPreset ? (
                    <>
                      <div className="tabular-nums relative z-10 mt-1.5 font-mono text-sm leading-tight font-bold text-ink sm:text-base">
                        {formatMessage(msg.calculator.insiderSummary90d, {
                          buys: healthMeta.insiderBuyCount90d,
                          sells: healthMeta.insiderSellCount90d,
                        })}
                      </div>
                      <div className="tabular-nums relative z-10 mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted">
                        <span>
                          {healthMeta.insiderNetBuy90dUsd !== null
                            ? `${msg.calculator.insiderNetUsdLabel}: ${formatCompactCurrency(
                                healthMeta.insiderNetBuy90dUsd,
                                "USD",
                                locale,
                              )}`
                            : "--"}
                        </span>
                        <Link
                          href={localizePath(
                            `/stock/${loadedPreset.ticker}#insiders`,
                            locale,
                          )}
                          className="font-semibold text-bull hover:underline"
                        >
                          {loadedPreset.ticker} →
                        </Link>
                      </div>
                    </>
                  ) : (
                    <div className="relative z-10 mt-1.5 text-xs leading-snug text-muted">
                      {msg.calculator.insiderManualNote}
                    </div>
                  )}
                </div>
              </div>

              {healthEval.warnings.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-rule pt-4">
                  {healthEval.warnings.map((w, idx) => {
                    const mark = WARNING_MARK[w.severity] ?? WARNING_MARK.info;
                    return (
                      <li
                        key={`${w.code}-${idx}`}
                        className="flex items-start gap-2.5 text-sm text-ink"
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-xs ${mark.colorClass}`}
                          aria-hidden="true"
                        >
                          {mark.symbol}
                        </span>
                        <span>
                          {formatMessage(msg.warnings[w.code], w.params ?? {})}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Projection & Sensitivity Tables */}
          {dcfResult.valid && (
            <>
              <section className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-6">
                <div className="kk-double-rule-bottom pb-2.5">
                  <h2 className="font-display text-lg font-bold text-ink sm:text-xl">
                    {msg.calculator.projectionTitle}
                  </h2>
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={msg.calculator.projectionTitle}
                  className="mt-3 overflow-x-auto"
                >
                  <table className="w-full text-left text-xs sm:text-sm">
                    <caption className="sr-only">
                      {formatMessage(msg.calculator.projectionCaption, {
                        currency,
                      })}
                    </caption>
                    <thead>
                      <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          {msg.calculator.colYear}
                        </th>
                        <th
                          scope="col"
                          className="py-2 pr-3 text-right font-semibold"
                        >
                          {msg.calculator.colRevenue}
                        </th>
                        <th
                          scope="col"
                          className="py-2 pr-3 text-right font-semibold"
                        >
                          {msg.calculator.colFcf}
                        </th>
                        <th
                          scope="col"
                          className="py-2 pr-3 text-right font-semibold"
                        >
                          {msg.calculator.colDiscountFactor}
                        </th>
                        <th scope="col" className="py-2 text-right font-semibold">
                          {msg.calculator.colPresentValue}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule font-mono">
                      {dcfResult.projections.map((row) => (
                        <tr key={row.year} className="hover:bg-subtle/40">
                          <th
                            scope="row"
                            className="py-2 pr-3 font-semibold text-ink"
                          >
                            Y{row.year}
                          </th>
                          <td className="tabular-nums py-2 pr-3 text-right text-ink">
                            {formatCompactCurrency(
                              row.revenueM * 1_000_000,
                              currency,
                              locale,
                            )}
                          </td>
                          <td
                            className={`tabular-nums py-2 pr-3 text-right ${
                              row.fcfM >= 0 ? "text-ink" : "text-bear"
                            }`}
                          >
                            {formatCompactCurrency(
                              row.fcfM * 1_000_000,
                              currency,
                              locale,
                            )}
                          </td>
                          <td className="tabular-nums py-2 pr-3 text-right text-muted">
                            {row.discountFactor.toFixed(2)}x
                          </td>
                          <td className="tabular-nums py-2 text-right font-semibold text-ink">
                            {formatCompactCurrency(
                              row.presentValueM * 1_000_000,
                              currency,
                              locale,
                            )}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-subtle/45 font-semibold">
                        <th scope="row" className="py-2.5 pr-3 text-ink">
                          {msg.calculator.terminalValueRow}
                        </th>
                        <td className="py-2.5 pr-3 text-right text-muted">--</td>
                        <td className="tabular-nums py-2.5 pr-3 text-right text-ink">
                          {formatCompactCurrency(
                            dcfResult.terminalValueM * 1_000_000,
                            currency,
                            locale,
                          )}
                        </td>
                        <td className="tabular-nums py-2.5 pr-3 text-right text-muted">
                          {Math.pow(
                            1 + parsedInputs.discountRatePct / 100,
                            parsedInputs.projectionYears,
                          ).toFixed(2)}
                          x
                        </td>
                        <td className="tabular-nums py-2.5 text-right text-bull">
                          {formatCompactCurrency(
                            dcfResult.pvTerminalValueM * 1_000_000,
                            currency,
                            locale,
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 3x3 Sensitivity Table */}
              <section className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-6">
                <div className="kk-double-rule-bottom pb-2.5">
                  <h2 className="font-display text-lg font-bold text-ink sm:text-xl">
                    {msg.calculator.sensitivityTitle}
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {msg.calculator.sensitivitySubtitle}
                  </p>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label={msg.calculator.sensitivityTitle}
                  className="mt-3 overflow-x-auto"
                >
                  <table className="w-full text-left font-mono text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b-2 border-rule-strong/30 text-[11px] uppercase text-muted">
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          {msg.calculator.sensitivityAxisLabel}
                        </th>
                        {dcfResult.sensitivity.growthRates.map((gr) => (
                          <th
                            key={gr}
                            scope="col"
                            className="tabular-nums py-2 px-2 text-right font-semibold"
                          >
                            {gr.toFixed(1)}%
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {dcfResult.sensitivity.discountRates.map((dr, rIdx) => (
                        <tr key={dr}>
                          <th
                            scope="row"
                            className="tabular-nums py-2.5 pr-3 font-semibold text-muted"
                          >
                            {dr.toFixed(1)}%
                          </th>
                          {dcfResult.sensitivity.cells[rIdx].map(
                            (val, cIdx) => {
                              const isCenter = rIdx === 1 && cIdx === 1;
                              return (
                                <td
                                  key={`${dr}-${cIdx}`}
                                  className={`tabular-nums py-2.5 px-2 text-right ${
                                    isCenter
                                      ? "rounded bg-bull-bg font-bold text-bull"
                                      : "text-ink"
                                  }`}
                                >
                                  {formatPerShare(val, currency, locale)}
                                </td>
                              );
                            },
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
