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

const VERDICT_STYLES: Record<string, string> = {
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

const WARNING_DOT: Record<string, string> = {
  critical: "bg-rose-500",
  warn: "bg-amber-500",
  good: "bg-emerald-500",
  info: "bg-sky-500",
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
          : "—";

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

  return (
    <section
      id="health"
      className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/80"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 pb-4 sm:gap-4 sm:pb-5 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {msg.company.healthCheckTitle}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500 sm:text-sm dark:text-zinc-400">
            {msg.entityClass[company.entityClass]}
            {company.sicDescription ? ` • ${company.sicDescription}` : ""}
            {sData.latestPeriodEnd
              ? ` • ${formatMessage(msg.company.asOfPeriod, {
                  date: sData.latestPeriodEnd,
                })}${sData.latestPeriodForm ? ` (${sData.latestPeriodForm})` : ""}`
              : ""}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-3.5 py-1 text-xs font-semibold sm:px-4 sm:py-1.5 ${
            VERDICT_STYLES[snapshot.verdict] ?? VERDICT_STYLES.watch
          }`}
        >
          {msg.verdict[snapshot.verdict]}
        </span>
      </div>

      {newer8kUrl && sData.newerEarnings8kDate && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-sky-900 sm:mt-5 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
          <span>
            {formatMessage(msg.company.newerEarningsBanner, {
              date: sData.newerEarnings8kDate,
              form: sData.latestPeriodForm ?? "10-Q/10-K",
              periodEnd: sData.latestPeriodEnd ?? "—",
            })}
          </span>
          <a
            href={newer8kUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center font-semibold text-sky-700 hover:underline dark:text-sky-300"
          >
            {msg.company.viewSecFiling}
          </a>
        </div>
      )}

      <div className="flex flex-col">
        <p className="order-2 mt-4 max-w-3xl text-sm leading-relaxed text-zinc-600 sm:order-1 sm:mt-5 sm:text-base dark:text-zinc-300">
          {summary}
        </p>

        <div className="order-1 mt-4 grid grid-cols-2 gap-2.5 sm:order-2 sm:mt-7 sm:gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.cashRunway}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {runwayDisplay}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.totalLiquidity}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {formatCompactCurrency(liquidityValue, currency, locale)}
            </div>
            {liquiditySubcaption && (
              <div className="tabular-nums mt-1 text-[11px] text-zinc-500 sm:mt-1.5 sm:text-xs dark:text-zinc-400">
                {liquiditySubcaption}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.shareDilution1y}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {dilutionDisplay}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.ttmFreeCashFlow}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {formatCompactCurrency(
                snapshot.fcfTtmNative ?? snapshot.fcfTtmUsd,
                currency,
                locale,
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.debtVsCash}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {snapshot.debtToCashRatio !== null
                ? `${snapshot.debtToCashRatio.toFixed(2)}x`
                : "—"}
            </div>
            {debtSubcaption && (
              <div className="tabular-nums mt-1 text-[11px] text-zinc-500 sm:mt-1.5 sm:text-xs dark:text-zinc-400">
                {debtSubcaption}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 sm:rounded-2xl sm:p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-[11px] font-medium text-zinc-500 sm:text-xs dark:text-zinc-400">
              {msg.company.offeringFilings12m}
            </div>
            <div className="tabular-nums mt-1.5 text-lg leading-tight font-bold wrap-break-word text-zinc-900 sm:mt-2 sm:text-3xl dark:text-zinc-100">
              {snapshot.offeringFilings12m}
            </div>
          </div>
        </div>
      </div>

      {snapshot.warningsJson.length > 0 && (
        <div className="mt-5 border-t border-zinc-200 pt-4 sm:mt-6 sm:pt-5 dark:border-zinc-800">
          <ul className="space-y-2.5">
            {initialWarnings.map((w, idx) => (
              <li
                key={`${w.code}-${idx}`}
                className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    WARNING_DOT[w.severity] ?? WARNING_DOT.info
                  }`}
                  aria-hidden="true"
                />
                <span>{renderHealthWarning(w, locale)}</span>
              </li>
            ))}
            {extraWarnings.map((w, idx) => (
              <li
                key={`${w.code}-desktop-${idx}`}
                className="hidden items-start gap-2.5 text-sm text-zinc-700 md:flex dark:text-zinc-300"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    WARNING_DOT[w.severity] ?? WARNING_DOT.info
                  }`}
                  aria-hidden="true"
                />
                <span>{renderHealthWarning(w, locale)}</span>
              </li>
            ))}
          </ul>

          {extraWarnings.length > 0 && (
            <details className="mt-3 md:hidden">
              <summary className="inline-flex min-h-10 cursor-pointer items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {formatMessage(msg.company.showMoreRows, {
                  count: extraWarnings.length,
                })}
              </summary>
              <ul className="mt-2 space-y-2.5">
                {extraWarnings.map((w, idx) => (
                  <li
                    key={`${w.code}-mobile-${idx}`}
                    className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300"
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        WARNING_DOT[w.severity] ?? WARNING_DOT.info
                      }`}
                      aria-hidden="true"
                    />
                    <span>{renderHealthWarning(w, locale)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
