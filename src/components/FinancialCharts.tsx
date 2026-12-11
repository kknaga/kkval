"use client";

import { useState } from "react";
import type { FinancialPeriodRow } from "@/db/schema";
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
} from "@/lib/i18n/locales";

export type FinancialChartPeriod = Pick<
  FinancialPeriodRow,
  | "periodEnd"
  | "periodType"
  | "isDecumulated"
  | "revenue"
  | "grossProfit"
  | "netIncome"
  | "totalLiquidity"
  | "totalDebt"
  | "operatingCashFlow"
  | "capex"
  | "freeCashFlow"
  | "sharesOutstanding"
>;

interface FinancialChartsProps {
  annual: FinancialChartPeriod[];
  quarterly: FinancialChartPeriod[];
  currency: string;
  locale: string;
  labels: {
    title: string;
    annual: string;
    quarterly: string;
    revenueAndIncome: string;
    cashVsDebt: string;
    cashFlowAndFcf: string;
    shareCountTrend: string;
    revenue: string;
    netIncome: string;
    cash: string;
    debt: string;
    ocf: string;
    fcf: string;
    shares: string;
    showAllCharts: string;
    singleChartView: string;
    tapBarHint: string;
  };
}

interface ContextRow {
  label: string;
  value: string;
}

interface InteractiveChartProps {
  title: string;
  periods: FinancialChartPeriod[];
  labelA: string;
  labelB?: string;
  pickA: (p: FinancialChartPeriod) => number | null;
  pickB?: (p: FinancialChartPeriod) => number | null;
  colorA: string;
  colorB?: string;
  formatVal: (v: number | null) => string;
  formatAxisVal: (v: number) => string;
  tapBarHint: string;
  showTrendLine?: boolean;
  buildContext: (
    p: FinancialChartPeriod,
    prev: FinancialChartPeriod | undefined,
    first: FinancialChartPeriod | undefined,
  ) => ContextRow[];
}

function pctDelta(curr: number | null, prev: number | null | undefined): number | null {
  if (
    curr === null ||
    prev === null ||
    prev === undefined ||
    !Number.isFinite(curr) ||
    !Number.isFinite(prev) ||
    Math.abs(prev) < 1e-9
  ) {
    return null;
  }
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function InteractiveFinancialChart({
  title,
  periods,
  labelA,
  labelB,
  pickA,
  pickB,
  colorA,
  colorB = "#2b5b84",
  formatVal,
  formatAxisVal,
  tapBarHint,
  showTrendLine = false,
  buildContext,
}: InteractiveChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const ordered = [...periods].reverse();

  const vals = ordered.flatMap((p) => {
    const out: number[] = [];
    const a = pickA(p);
    const b = pickB ? pickB(p) : null;
    if (a !== null && Number.isFinite(a)) out.push(a);
    if (b !== null && Number.isFinite(b)) out.push(b);
    return out;
  });

  if (vals.length === 0) {
    return (
      <div className="rounded-md border border-rule bg-surface p-4 sm:p-6">
        <div className="font-display text-base font-bold text-ink">
          {title}
        </div>
        <p className="mt-8 text-center font-mono text-xs text-muted">--</p>
      </div>
    );
  }

  const rawMax = Math.max(0, ...vals);
  const rawMin = Math.min(0, ...vals);
  const maxVal = rawMax === 0 && rawMin === 0 ? 1 : rawMax * 1.08;
  const minVal = rawMin < 0 ? rawMin * 1.08 : 0;
  const range = maxVal - minVal || 1;

  const W = 460;
  const H = 205;
  const padL = 56;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const zeroY = padT + (maxVal / range) * plotH;
  const slotW = plotW / Math.max(1, ordered.length);
  const barW = pickB
    ? Math.max(6, Math.min(18, slotW * 0.32))
    : Math.max(8, Math.min(26, slotW * 0.5));

  const ticks = [
    maxVal,
    minVal + range * 0.66,
    minVal + range * 0.33,
    minVal,
  ];

  const rawActiveIdx = pinnedIdx ?? hoveredIdx;
  const activeIdx =
    rawActiveIdx !== null &&
    rawActiveIdx >= 0 &&
    rawActiveIdx < ordered.length
      ? rawActiveIdx
      : null;
  const readoutIdx = activeIdx !== null ? activeIdx : ordered.length - 1;
  const readoutPeriod = ordered[readoutIdx];
  const readoutPrev = readoutIdx > 0 ? ordered[readoutIdx - 1] : undefined;
  const readoutA = readoutPeriod ? pickA(readoutPeriod) : null;
  const readoutB = readoutPeriod && pickB ? pickB(readoutPeriod) : null;
  const readoutContext = readoutPeriod
    ? buildContext(readoutPeriod, readoutPrev, ordered[0])
    : [];

  const trendPoints = showTrendLine
    ? ordered
        .map((p, i) => {
          const val = pickA(p);
          if (val === null || !Number.isFinite(val)) return null;
          const x = padL + i * slotW + slotW / 2;
          const y = padT + ((maxVal - val) / range) * plotH;
          return { x, y, val };
        })
        .filter((pt): pt is { x: number; y: number; val: number } => pt !== null)
    : [];

  const hoveredPeriod = activeIdx !== null ? ordered[activeIdx] : null;
  const alignRightTooltip =
    activeIdx !== null && activeIdx >= Math.ceil(ordered.length / 2);

  return (
    <div className="relative rounded-md border border-rule bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-3">
        <div>
          <h3 className="font-display text-base font-bold text-ink sm:text-lg">
            {title}
          </h3>
          <div className="mt-0.5 font-mono text-xs text-muted sm:text-[11px]">
            {readoutPeriod ? readoutPeriod.periodEnd : ""}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted sm:text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: colorA }}
            />
            {labelA}:{" "}
            <strong className="tabular-nums font-mono text-ink">
              {formatVal(readoutA)}
            </strong>
          </span>
          {labelB && pickB && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: colorB }}
              />
              {labelB}:{" "}
              <strong className="tabular-nums font-mono text-ink">
                {formatVal(readoutB)}
              </strong>
            </span>
          )}
        </div>
      </div>

      <div
        className="relative mt-3"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-52 w-full overflow-visible select-none sm:h-48"
          role="img"
          aria-label={title}
        >
          {/* Horizontal gridlines + Y-axis labels */}
          {ticks.map((tickVal, idx) => {
            const y = padT + ((maxVal - tickVal) / range) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="currentColor"
                  strokeDasharray="2 3"
                  className="text-rule"
                  strokeWidth={1}
                />
                <text
                  x={padL - 6}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10.5"
                  className="tabular-nums fill-muted font-mono"
                >
                  {formatAxisVal(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Zero baseline */}
          <line
            x1={padL}
            y1={zeroY}
            x2={W - padR}
            y2={zeroY}
            stroke="currentColor"
            className="text-rule-strong/50"
            strokeWidth={1.2}
          />

          {/* Bars + interactive column hit zones */}
          {ordered.map((p, i) => {
            const colX = padL + i * slotW;
            const cx = colX + slotW / 2;
            const a = pickA(p);
            const b = pickB ? pickB(p) : null;
            const isActive = activeIdx === i;

            const rectFor = (
              val: number | null,
              xOffset: number,
              fill: string,
            ) => {
              if (val === null || !Number.isFinite(val)) return null;
              const yVal = padT + ((maxVal - val) / range) * plotH;
              const y = Math.min(zeroY, yVal);
              const h = Math.max(2, Math.abs(zeroY - yVal));
              return (
                <rect
                  x={cx + xOffset}
                  y={y}
                  width={barW}
                  height={h}
                  rx={1.5}
                  fill={fill}
                  opacity={activeIdx === null || isActive ? 1 : 0.42}
                />
              );
            };

            const showLabel =
              ordered.length <= 8 || i % 2 === 0 || i === ordered.length - 1;

            return (
              <g key={p.periodEnd}>
                {isActive && (
                  <rect
                    x={colX + 1}
                    y={padT}
                    width={Math.max(4, slotW - 2)}
                    height={plotH}
                    rx={2}
                    className="fill-subtle/70"
                  />
                )}
                {pickB ? (
                  <>
                    {rectFor(a, -barW - 1, colorA)}
                    {rectFor(b, 1, colorB)}
                  </>
                ) : (
                  rectFor(a, -barW / 2, colorA)
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={H - 6}
                    textAnchor="middle"
                    fontSize="10.5"
                    className={
                      isActive
                        ? "fill-ink font-mono font-semibold"
                        : "fill-muted font-mono"
                    }
                  >
                    {p.periodEnd.slice(2, 7)}
                  </text>
                )}
                <rect
                  x={colX}
                  y={padT}
                  width={slotW}
                  height={plotH + padB}
                  fill="transparent"
                  className="cursor-pointer outline-none"
                  tabIndex={0}
                  aria-label={`${p.periodEnd}: ${labelA} ${formatVal(a)}${labelB && pickB ? `, ${labelB} ${formatVal(b)}` : ""}`}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "touch") {
                      setHoveredIdx(i);
                    }
                  }}
                  onFocus={() => setHoveredIdx(i)}
                  onBlur={() => setHoveredIdx(null)}
                  onClick={() =>
                    setPinnedIdx((prev) => (prev === i ? null : i))
                  }
                />
              </g>
            );
          })}

          {/* Optional overlaid trend line (used for share count dilution) */}
          {showTrendLine && trendPoints.length >= 2 && (
            <>
              <polyline
                fill="none"
                stroke="#9a6d1f"
                strokeWidth={2}
                strokeLinejoin="round"
                points={trendPoints.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                pointerEvents="none"
              />
              {trendPoints.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={activeIdx === idx ? 4.5 : 2.5}
                  fill="#9a6d1f"
                  stroke="#fbf8f2"
                  strokeWidth={1}
                  pointerEvents="none"
                />
              ))}
            </>
          )}
        </svg>

        {/* Desktop Floating Hover Tooltip */}
        {hoveredPeriod && (
          <div
            role="status"
            className={`kk-double-rule-top pointer-events-none absolute top-1 z-20 hidden w-56 rounded-md border border-rule-strong bg-surface/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs sm:block ${
              alignRightTooltip ? "left-14" : "right-2"
            }`}
          >
            <div className="flex items-center justify-between border-b border-rule pb-1 font-mono font-semibold text-ink">
              <span className="tabular-nums">{hoveredPeriod.periodEnd}</span>
              <span className="text-[10px] font-normal text-muted">
                {hoveredPeriod.periodType === "annual" ? "FY" : "Q"}
                {hoveredPeriod.isDecumulated ? " • calc" : ""}
              </span>
            </div>

            <div className="mt-1.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span
                    className="h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: colorA }}
                  />
                  {labelA}
                </span>
                <span className="tabular-nums font-mono font-semibold text-ink">
                  {formatVal(pickA(hoveredPeriod))}
                </span>
              </div>

              {labelB && pickB && (
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span
                      className="h-2 w-2 rounded-[2px]"
                      style={{ backgroundColor: colorB }}
                    />
                    {labelB}
                  </span>
                  <span className="tabular-nums font-mono font-semibold text-ink">
                    {formatVal(pickB(hoveredPeriod))}
                  </span>
                </div>
              )}
            </div>

            {readoutContext.length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-rule pt-1.5">
                {readoutContext.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 text-[10px]"
                  >
                    <span className="text-muted">{row.label}</span>
                    <span className="tabular-nums font-mono font-medium text-ink">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile Inline Period Breakdown Panel */}
        {readoutPeriod && (
          <div className="mt-3 rounded-md border border-rule bg-subtle/50 p-3 text-xs sm:hidden">
            <div className="flex items-center justify-between gap-2 border-b border-rule pb-1.5">
              <span className="tabular-nums font-mono font-semibold text-ink">
                {readoutPeriod.periodEnd}
              </span>
              <span className="font-mono text-[11px] text-muted">
                {readoutPeriod.periodType === "annual" ? "FY" : "Q"}
                {readoutPeriod.isDecumulated ? " • calc" : ""}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <span
                    className="h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: colorA }}
                  />
                  {labelA}
                </div>
                <div className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                  {formatVal(readoutA)}
                </div>
              </div>

              {labelB && pickB && (
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                    <span
                      className="h-2 w-2 rounded-[2px]"
                      style={{ backgroundColor: colorB }}
                    />
                    {labelB}
                  </div>
                  <div className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                    {formatVal(readoutB)}
                  </div>
                </div>
              )}
            </div>

            {readoutContext.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-rule pt-2 text-[11px]">
                {readoutContext.map((row) => (
                  <div key={row.label} className="inline-flex items-center gap-1">
                    <span className="text-muted">{row.label}:</span>
                    <span className="tabular-nums font-mono font-semibold text-ink">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeIdx === null && (
              <div className="mt-2 text-[11px] text-muted">{tapBarHint}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function FinancialCharts({
  annual,
  quarterly,
  currency,
  locale,
  labels,
}: FinancialChartsProps) {
  const [mode, setMode] = useState<"annual" | "quarterly">(
    annual.length >= 2 ? "annual" : "quarterly",
  );
  const [activeChartIdx, setActiveChartIdx] = useState(0);
  const [showAllMobile, setShowAllMobile] = useState(false);

  const periods =
    mode === "annual" ? annual.slice(0, 8) : quarterly.slice(0, 12);

  const fmtCurr = (v: number | null) =>
    formatCompactCurrency(v, currency, locale);
  const fmtCurrAxis = (v: number) =>
    formatCompactCurrency(v, currency, locale);
  const fmtShares = (v: number | null) => formatCompactNumber(v, locale);
  const fmtSharesAxis = (v: number) => formatCompactNumber(v, locale);

  const chartTabs = [
    labels.revenueAndIncome,
    labels.cashVsDebt,
    labels.cashFlowAndFcf,
    labels.shareCountTrend,
  ];

  const mobileVisibility = (idx: number) =>
    showAllMobile || activeChartIdx === idx ? "block" : "hidden md:block";

  return (
    <section id="charts" className="space-y-4 sm:space-y-6">
      <div className="kk-double-rule-bottom flex flex-wrap items-center justify-between gap-3 pb-3">
        <h2 className="font-display text-2xl font-bold text-ink">
          {labels.title}
        </h2>
        <div
          role="tablist"
          className="inline-flex rounded-md border border-rule bg-subtle p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "annual"}
            onClick={() => setMode("annual")}
            className={`min-h-10 cursor-pointer rounded px-3.5 py-2 font-mono text-xs font-semibold tracking-wider uppercase transition-colors sm:min-h-0 sm:px-3 sm:py-1 ${
              mode === "annual"
                ? "bg-board text-board-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            {labels.annual}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "quarterly"}
            onClick={() => setMode("quarterly")}
            className={`min-h-10 cursor-pointer rounded px-3.5 py-2 font-mono text-xs font-semibold tracking-wider uppercase transition-colors sm:min-h-0 sm:px-3 sm:py-1 ${
              mode === "quarterly"
                ? "bg-board text-board-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            {labels.quarterly}
          </button>
        </div>
      </div>

      {/* Mobile Progressive Disclosure Chart Switcher */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {chartTabs.map((tabLabel, idx) => {
            const active = !showAllMobile && activeChartIdx === idx;
            return (
              <button
                key={tabLabel}
                type="button"
                onClick={() => {
                  setShowAllMobile(false);
                  setActiveChartIdx(idx);
                }}
                aria-pressed={active}
                className={`min-h-10 shrink-0 rounded border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-bull bg-bull-bg font-semibold text-bull"
                    : "border-rule bg-surface text-muted"
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setShowAllMobile((v) => !v)}
          aria-pressed={showAllMobile}
          className="min-h-10 shrink-0 rounded border border-rule bg-subtle px-3 font-mono text-[11px] font-semibold text-ink"
        >
          {showAllMobile ? labels.singleChartView : labels.showAllCharts}
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className={mobileVisibility(0)}>
          <InteractiveFinancialChart
            title={labels.revenueAndIncome}
            periods={periods}
            labelA={labels.revenue}
            labelB={labels.netIncome}
            pickA={(p) => p.revenue}
            pickB={(p) => p.netIncome}
            colorA="#166534"
            colorB="#2b5b84"
            formatVal={fmtCurr}
            formatAxisVal={fmtCurrAxis}
            tapBarHint={labels.tapBarHint}
            buildContext={(p, prev) => {
              const rows: ContextRow[] = [];
              const revChange = pctDelta(p.revenue, prev?.revenue);
              if (revChange !== null) {
                rows.push({
                  label: `${labels.revenue} Δ`,
                  value: formatPercent(revChange),
                });
              }
              if (p.revenue && p.revenue > 0 && p.netIncome !== null) {
                rows.push({
                  label: "Net Margin",
                  value: `${((p.netIncome / p.revenue) * 100).toFixed(1)}%`,
                });
              }
              if (p.revenue && p.revenue > 0 && p.grossProfit !== null) {
                rows.push({
                  label: "Gross Margin",
                  value: `${((p.grossProfit / p.revenue) * 100).toFixed(1)}%`,
                });
              }
              return rows;
            }}
          />
        </div>

        <div className={mobileVisibility(1)}>
          <InteractiveFinancialChart
            title={labels.cashVsDebt}
            periods={periods}
            labelA={labels.cash}
            labelB={labels.debt}
            pickA={(p) => p.totalLiquidity}
            pickB={(p) => p.totalDebt}
            colorA="#157347"
            colorB="#a6262c"
            formatVal={fmtCurr}
            formatAxisVal={fmtCurrAxis}
            tapBarHint={labels.tapBarHint}
            buildContext={(p) => {
              const rows: ContextRow[] = [];
              if (p.totalLiquidity !== null) {
                const netCash = p.totalLiquidity - (p.totalDebt ?? 0);
                rows.push({ label: "Net Cash", value: fmtCurr(netCash) });
              }
              if (
                p.totalDebt !== null &&
                p.totalLiquidity !== null &&
                p.totalLiquidity > 0
              ) {
                rows.push({
                  label: "Debt / Liquidity",
                  value: `${(p.totalDebt / p.totalLiquidity).toFixed(2)}x`,
                });
              }
              return rows;
            }}
          />
        </div>

        <div className={mobileVisibility(2)}>
          <InteractiveFinancialChart
            title={labels.cashFlowAndFcf}
            periods={periods}
            labelA={labels.ocf}
            labelB={labels.fcf}
            pickA={(p) => p.operatingCashFlow}
            pickB={(p) => p.freeCashFlow}
            colorA="#1d5c7a"
            colorB="#8a5f14"
            formatVal={fmtCurr}
            formatAxisVal={fmtCurrAxis}
            tapBarHint={labels.tapBarHint}
            buildContext={(p) => {
              const rows: ContextRow[] = [];
              if (p.capex !== null) {
                rows.push({ label: "CapEx", value: fmtCurr(p.capex) });
              }
              if (p.revenue && p.revenue > 0 && p.freeCashFlow !== null) {
                rows.push({
                  label: "FCF Margin",
                  value: `${((p.freeCashFlow / p.revenue) * 100).toFixed(1)}%`,
                });
              }
              return rows;
            }}
          />
        </div>

        <div className={mobileVisibility(3)}>
          <InteractiveFinancialChart
            title={labels.shareCountTrend}
            periods={periods}
            labelA={labels.shares}
            pickA={(p) => p.sharesOutstanding}
            colorA="#b46914"
            formatVal={fmtShares}
            formatAxisVal={fmtSharesAxis}
            tapBarHint={labels.tapBarHint}
            showTrendLine
            buildContext={(p, prev, first) => {
              const rows: ContextRow[] = [];
              const stepDelta = pctDelta(
                p.sharesOutstanding,
                prev?.sharesOutstanding,
              );
              if (stepDelta !== null) {
                rows.push({
                  label: "Period Δ",
                  value: formatPercent(stepDelta),
                });
              }
              if (first && first.periodEnd !== p.periodEnd) {
                const cumDelta = pctDelta(
                  p.sharesOutstanding,
                  first.sharesOutstanding,
                );
                if (cumDelta !== null) {
                  rows.push({
                    label: `Since ${first.periodEnd.slice(0, 4)}`,
                    value: formatPercent(cumDelta),
                  });
                }
              }
              return rows;
            }}
          />
        </div>
      </div>
    </section>
  );
}
