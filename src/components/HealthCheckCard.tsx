import type { CompanyHealthSnapshotRow, CompanyRow } from "@/db/schema";
import { formatCompactCurrency, formatPercent } from "@/lib/i18n/locales";
import {
  formatMessage,
  getMessages,
  renderHealthSummary,
  renderHealthWarning,
} from "@/lib/i18n/messages";
import { buildSecFilingUrl } from "@/lib/sec/client";

interface HealthCheckCardProps {
  company: CompanyRow;
  snapshot: CompanyHealthSnapshotRow;
  locale: string;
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

export function HealthCheckCard({
  company,
  snapshot,
  locale,
}: HealthCheckCardProps) {
  const msg = getMessages(locale);
  const currency = company.reportingCurrency || "USD";

  const runwayDisplay =
    company.entityClass === "spac" || company.entityClass === "financial"
      ? msg.company.notApplicableSector
      : snapshot.isCashFlowPositive
        ? msg.company.cashFlowPositive
        : snapshot.cashRunwayMonths !== null
          ? `${snapshot.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`
          : "--";

  const dilutionDisplay = snapshot.possibleReverseSplit
    ? msg.company.reverseSplitFlag
    : formatPercent(snapshot.shareDilution1yPct);

  const summary = renderHealthSummary(snapshot.summaryDataJson, locale);
  const sData = snapshot.summaryDataJson;
  const liquidityValue =
    snapshot.totalLiquidityNative ?? snapshot.totalLiquidityUsd;
  const hasBreakdown =
    sData.latestCashNative != null &&
    sData.latestShortTermInvestmentsNative != null &&
    sData.latestShortTermInvestmentsNative > 0;
  const liquiditySubcaption = hasBreakdown
    ? formatMessage(msg.company.cashBreakdown, {
        cash: formatCompactCurrency(sData.latestCashNative, currency, locale),
        stInv: formatCompactCurrency(
          sData.latestShortTermInvestmentsNative,
          currency,
          locale,
        ),
      })
    : sData.latestLiquidityIncludesShortTermInv === false
      ? msg.company.cashOnlyNote
      : null;

  const debtNative = sData.latestDebtNative;
  const netCashNative =
    liquidityValue !== null && debtNative != null
      ? liquidityValue - debtNative
      : null;
  const debtSubcaption =
    debtNative != null && netCashNative !== null
      ? formatMessage(msg.company.debtBreakdown, {
          debt: formatCompactCurrency(debtNative, currency, locale),
          netCash: formatCompactCurrency(netCashNative, currency, locale),
        })
      : null;

  const newer8kUrl =
    sData.newerEarnings8kAccn && sData.newerEarnings8kDate
      ? buildSecFilingUrl(
          company.cik,
          sData.newerEarnings8kAccn,
          sData.newerEarnings8kDoc,
        )
      : null;

  const initialWarnings = snapshot.warningsJson.slice(0, 3);
  const extraWarnings = snapshot.warningsJson.slice(3);
  const verdictMeta = VERDICT_META[snapshot.verdict] ?? VERDICT_META.watch;

  return (
    <section
      id="health"
      className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brass-line/40 bg-board px-4 py-4 text-board-ink sm:gap-4 sm:px-7 sm:py-5">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold tracking-tight text-board-ink sm:text-2xl">
            {msg.company.healthCheckTitle}
          </h2>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-board-ink/75 sm:text-xs">
            {msg.entityClass[company.entityClass]}
            {company.sicDescription ? ` • ${company.sicDescription}` : ""}
            {sData.latestPeriodEnd
              ? ` • ${formatMessage(msg.company.asOfPeriod, {
                  date: sData.latestPeriodEnd,
                })}`
              : ""}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-3.5 py-1.5 font-mono text-xs font-bold tracking-wider uppercase ${verdictMeta.classes}`}
        >
          <span aria-hidden="true">{verdictMeta.symbol}</span>
          <span>{msg.verdict[snapshot.verdict]}</span>
        </span>
      </div>

      <div className="p-4 sm:p-7">
        {newer8kUrl && sData.newerEarnings8kDate && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warn-border bg-warn-bg px-4 py-3 text-xs text-warn sm:mb-5">
            <span>
              {formatMessage(msg.company.newerEarningsBanner, {
                date: sData.newerEarnings8kDate,
                form: sData.latestPeriodForm ?? "10-Q/10-K",
                periodEnd: sData.latestPeriodEnd ?? "--",
              })}
            </span>
            <a
              href={newer8kUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center font-mono font-semibold text-ink underline-offset-4 hover:underline"
            >
              {msg.company.viewSecFiling}
            </a>
          </div>
        )}

        <div className="flex flex-col">
          <p className="order-2 mt-4 max-w-3xl border-l-2 border-brass-line/70 pl-3.5 text-sm leading-relaxed text-muted sm:order-1 sm:mt-0 sm:mb-6 sm:text-base">
            {summary}
          </p>

          <div className="order-1 grid grid-cols-2 gap-2.5 sm:order-2 sm:gap-4 lg:grid-cols-3">
            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.cashRunway}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {runwayDisplay}
              </div>
            </div>

            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.totalLiquidity}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {formatCompactCurrency(liquidityValue, currency, locale)}
              </div>
              {liquiditySubcaption && (
                <div className="tabular-nums relative z-10 mt-1 font-mono text-[11px] text-muted sm:mt-1.5">
                  {liquiditySubcaption}
                </div>
              )}
            </div>

            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.shareDilution1y}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {dilutionDisplay}
              </div>
            </div>

            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.ttmFreeCashFlow}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {formatCompactCurrency(
                  snapshot.fcfTtmNative ?? snapshot.fcfTtmUsd,
                  currency,
                  locale,
                )}
              </div>
            </div>

            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.debtVsCash}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {snapshot.debtToCashRatio !== null
                  ? `${snapshot.debtToCashRatio.toFixed(2)}x`
                  : "--"}
              </div>
              {debtSubcaption && (
                <div className="tabular-nums relative z-10 mt-1 font-mono text-[11px] text-muted sm:mt-1.5">
                  {debtSubcaption}
                </div>
              )}
            </div>

            <div className="kk-split-flap rounded-md border border-rule bg-subtle/55 p-3.5 sm:p-5">
              <div className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase text-muted sm:text-[11px]">
                {msg.company.offeringFilings12m}
              </div>
              <div className="tabular-nums relative z-10 mt-1.5 font-mono text-lg leading-tight font-bold wrap-break-word text-ink sm:mt-2 sm:text-2xl">
                {snapshot.offeringFilings12m}
              </div>
            </div>
          </div>
        </div>

        {snapshot.warningsJson.length > 0 && (
          <div className="mt-5 border-t border-rule pt-4 sm:mt-6 sm:pt-5">
            <ul className="space-y-2">
              {initialWarnings.map((w, idx) => {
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
                    <span>{renderHealthWarning(w, locale)}</span>
                  </li>
                );
              })}
              {extraWarnings.map((w, idx) => {
                const mark = WARNING_MARK[w.severity] ?? WARNING_MARK.info;
                return (
                  <li
                    key={`${w.code}-desktop-${idx}`}
                    className="hidden items-start gap-2.5 text-sm text-ink md:flex"
                  >
                    <span
                      className={`mt-0.5 shrink-0 font-mono text-xs ${mark.colorClass}`}
                      aria-hidden="true"
                    >
                      {mark.symbol}
                    </span>
                    <span>{renderHealthWarning(w, locale)}</span>
                  </li>
                );
              })}
            </ul>

            {extraWarnings.length > 0 && (
              <details className="mt-3 md:hidden">
                <summary className="inline-flex min-h-10 cursor-pointer items-center font-mono text-xs font-semibold text-bull">
                  {formatMessage(msg.company.showMoreRows, {
                    count: extraWarnings.length,
                  })}
                </summary>
                <ul className="mt-2 space-y-2">
                  {extraWarnings.map((w, idx) => {
                    const mark = WARNING_MARK[w.severity] ?? WARNING_MARK.info;
                    return (
                      <li
                        key={`${w.code}-mobile-${idx}`}
                        className="flex items-start gap-2.5 text-sm text-ink"
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-xs ${mark.colorClass}`}
                          aria-hidden="true"
                        >
                          {mark.symbol}
                        </span>
                        <span>{renderHealthWarning(w, locale)}</span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
