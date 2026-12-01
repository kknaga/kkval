import { ChevronDown } from "lucide-react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { FinancialPeriodRow } from "@/db/schema";
import { formatCompactCurrency, formatCompactNumber } from "@/lib/i18n/locales";
import { buildSecFilingUrl } from "@/lib/sec/client";
import type { Messages } from "@/lib/i18n/messages";

interface ProvenanceTableProps {
  cik: string;
  periods: FinancialPeriodRow[];
  currency: string;
  locale: string;
  msg: Messages["company"];
}

export function ProvenanceTable({
  cik,
  periods,
  currency,
  locale,
  msg,
}: ProvenanceTableProps) {
  const rows = periods.slice(0, 6);
  if (rows.length === 0) return null;
  const hasSplitAdjustedRows = rows.some(
    (p) => p.provenanceJson.sharesOutstanding?.splitAdjustedFactor != null,
  );

  return (
    <section
      id="provenance"
      className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70"
    >
      <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
        {msg.provenanceTitle}
      </h2>
      <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
        {msg.provenanceNote}
        {hasSplitAdjustedRows ? ` (${msg.splitAdjustedNote})` : ""}
      </p>

      {/* Mobile Progressive-Disclosure Accordion */}
      <div className="mt-4 space-y-2.5 md:hidden">
        {rows.map((p, idx) => {
          const primaryProv =
            p.provenanceJson.revenue ??
            p.provenanceJson.operatingCashFlow ??
            p.provenanceJson.netIncome ??
            p.provenanceJson.totalLiquidity;
          const secUrl = primaryProv
            ? buildSecFilingUrl(cik, primaryProv.accn)
            : null;
          const cashProv = p.provenanceJson.cashAndEquivalents;
          const stInvProv = p.provenanceJson.shortTermInvestments;
          const liqProv = p.provenanceJson.totalLiquidity;
          const sharesProv = p.provenanceJson.sharesOutstanding;

          const tagRows: Array<{ label: string; tag: string }> = [];
          if (p.provenanceJson.revenue?.tag) {
            tagRows.push({
              label: msg.metricRevenue,
              tag: p.provenanceJson.revenue.tag,
            });
          }
          if (p.provenanceJson.netIncome?.tag) {
            tagRows.push({
              label: msg.metricNetIncome,
              tag: p.provenanceJson.netIncome.tag,
            });
          }
          if (cashProv && stInvProv) {
            tagRows.push({
              label: msg.metricCash,
              tag: `${cashProv.tag} + ${stInvProv.tag}`,
            });
          } else if (liqProv?.tag) {
            tagRows.push({ label: msg.metricCash, tag: liqProv.tag });
          }
          if (p.provenanceJson.operatingCashFlow?.tag) {
            tagRows.push({
              label: msg.metricOcf,
              tag: p.provenanceJson.operatingCashFlow.tag,
            });
          }
          if (p.provenanceJson.totalDebt?.tag) {
            tagRows.push({
              label: msg.metricDebt,
              tag: p.provenanceJson.totalDebt.tag,
            });
          }
          if (sharesProv?.tag) {
            tagRows.push({ label: msg.metricShares, tag: sharesProv.tag });
          }

          return (
            <details
              key={`${p.periodType}-${p.periodEnd}-mobile`}
              open={idx === 0}
              className="group rounded-xl border border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="tabular-nums font-mono font-bold text-zinc-900 dark:text-zinc-100">
                    {p.periodEnd}
                  </span>
                  {primaryProv && (
                    <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {primaryProv.form}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {formatCompactCurrency(p.revenue, currency, locale)}
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </div>
              </summary>

              <div className="space-y-3 border-t border-zinc-200/80 px-3.5 py-3 dark:border-zinc-800">
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricRevenue}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.revenue, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricNetIncome}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.netIncome, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricCash}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.totalLiquidity, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricOcf}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.operatingCashFlow, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricFcf}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.freeCashFlow, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricDebt}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactCurrency(p.totalDebt, currency, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      {msg.metricShares}
                    </dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCompactNumber(p.sharesOutstanding, locale)}
                      {sharesProv?.splitAdjustedFactor != null && "*"}
                    </dd>
                  </div>
                </dl>

                {tagRows.length > 0 && (
                  <details className="rounded-lg border border-zinc-200/70 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                    <summary className="flex min-h-9 cursor-pointer items-center text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                      {msg.xbrlTags}
                    </summary>
                    <dl className="mt-2 space-y-1.5 border-t border-zinc-100 pt-2 text-[11px] dark:border-zinc-800">
                      {tagRows.map((tr) => (
                        <div key={tr.label}>
                          <dt className="text-zinc-500 dark:text-zinc-400">
                            {tr.label}
                          </dt>
                          <dd className="font-mono text-zinc-800 dark:text-zinc-200">
                            {tr.tag}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}

                {secUrl && primaryProv && (
                  <a
                    href={secUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 w-full items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    SEC EDGAR ({primaryProv.form} • {primaryProv.filed}) →
                  </a>
                )}
              </div>
            </details>
          );
        })}
      </div>

      {/* Desktop 9-Column Table with Sticky Date Column */}
      <div
        tabIndex={0}
        role="region"
        aria-label={msg.provenanceTitle}
        className="mt-6 hidden overflow-x-auto focus:outline-2 focus:outline-emerald-500 md:block"
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <th className="sticky left-0 z-10 bg-white py-3 pr-4 font-medium dark:bg-zinc-900">
                {msg.colDate}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricRevenue}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricNetIncome}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricCash}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricOcf}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricFcf}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricDebt}
              </th>
              <th className="py-3 pr-4 text-right font-medium">
                {msg.metricShares}
              </th>
              <th className="py-3 text-right font-medium">{msg.colFiling}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {rows.map((p) => {
              const primaryProv =
                p.provenanceJson.revenue ??
                p.provenanceJson.operatingCashFlow ??
                p.provenanceJson.netIncome ??
                p.provenanceJson.totalLiquidity;
              const secUrl = primaryProv
                ? buildSecFilingUrl(cik, primaryProv.accn)
                : null;

              const cashProv = p.provenanceJson.cashAndEquivalents;
              const stInvProv = p.provenanceJson.shortTermInvestments;
              const liqProv = p.provenanceJson.totalLiquidity;
              const liquidityTitle =
                cashProv && stInvProv
                  ? `${cashProv.tag} (${formatCompactCurrency(cashProv.val, currency, locale)}) + ${stInvProv.tag} (${formatCompactCurrency(stInvProv.val, currency, locale)})`
                  : liqProv
                    ? p.shortTermInvestments === null &&
                      liqProv.tag === cashProv?.tag
                      ? `${liqProv.tag} (${msg.cashOnlyNote})`
                      : liqProv.tag
                    : undefined;

              const sharesProv = p.provenanceJson.sharesOutstanding;
              const sharesTitle = sharesProv
                ? sharesProv.splitAdjustedFactor != null
                  ? `${sharesProv.tag} (${msg.splitAdjustedNote} ×${sharesProv.splitAdjustedFactor})`
                  : sharesProv.tag
                : undefined;

              return (
                <tr key={`${p.periodType}-${p.periodEnd}`}>
                  <td className="sticky left-0 z-10 tabular-nums whitespace-nowrap bg-white py-4 pr-4 font-medium text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                    {p.periodEnd}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={p.provenanceJson.revenue?.tag}
                  >
                    {formatCompactCurrency(p.revenue, currency, locale)}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={p.provenanceJson.netIncome?.tag}
                  >
                    {formatCompactCurrency(p.netIncome, currency, locale)}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={liquidityTitle}
                  >
                    {formatCompactCurrency(p.totalLiquidity, currency, locale)}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={p.provenanceJson.operatingCashFlow?.tag}
                  >
                    {formatCompactCurrency(p.operatingCashFlow, currency, locale)}
                  </td>
                  <td className="tabular-nums whitespace-nowrap py-4 pr-4 text-right">
                    {formatCompactCurrency(p.freeCashFlow, currency, locale)}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={p.provenanceJson.totalDebt?.tag}
                  >
                    {formatCompactCurrency(p.totalDebt, currency, locale)}
                  </td>
                  <td
                    className="tabular-nums whitespace-nowrap py-4 pr-4 text-right"
                    title={sharesTitle}
                  >
                    {formatCompactNumber(p.sharesOutstanding, locale)}
                    {sharesProv?.splitAdjustedFactor != null && (
                      <span
                        className="ml-0.5 text-xs text-zinc-400"
                        aria-label={msg.splitAdjustedNote}
                      >
                        *
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-4 text-right">
                    {secUrl && primaryProv ? (
                      <a
                        href={secUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                        title={`${primaryProv.taxonomy}:${primaryProv.tag} (${primaryProv.filed})`}
                      >
                        {primaryProv.form}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
