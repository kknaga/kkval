import { ChevronDown } from "lucide-react";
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
      className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs"
    >
      <div className="border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
        <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
          {msg.provenanceTitle}
        </h2>
        <p className="mt-0.5 text-xs text-board-ink/75">
          {msg.provenanceNote}
          {hasSplitAdjustedRows ? ` (${msg.splitAdjustedNote})` : ""}
        </p>
      </div>

      <div className="p-4 sm:p-6">
        {/* Mobile Progressive-Disclosure Accordion */}
        <div className="space-y-2.5 md:hidden">
          {rows.map((p, idx) => {
            const primaryProv =
              p.provenanceJson.revenue ??
              p.provenanceJson.operatingCashFlow ??
              p.provenanceJson.netIncome ??
              p.provenanceJson.totalLiquidity;
            const secUrl = primaryProv
              ? buildSecFilingUrl(cik, primaryProv.accn)
              : null;
            const sharesProv = p.provenanceJson.sharesOutstanding;

            return (
              <details
                key={`${p.periodType}-${p.periodEnd}-mobile`}
                open={idx === 0}
                className="group rounded-md border border-rule bg-page/70"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="tabular-nums font-mono font-bold text-ink">
                      {p.periodEnd}
                    </span>
                    {primaryProv && (
                      <span className="rounded border border-rule bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
                        {primaryProv.form}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums font-mono text-xs font-semibold text-ink">
                      {formatCompactCurrency(p.revenue, currency, locale)}
                    </span>
                    <ChevronDown
                      className="h-4 w-4 text-muted transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </div>
                </summary>

                <div className="space-y-3 border-t border-rule px-3.5 py-3">
                  <dl className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <dt className="text-muted">{msg.metricRevenue}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.revenue, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricNetIncome}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.netIncome, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricCash}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.totalLiquidity, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricOcf}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.operatingCashFlow, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricFcf}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.freeCashFlow, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricDebt}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactCurrency(p.totalDebt, currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{msg.metricShares}</dt>
                      <dd className="tabular-nums mt-0.5 font-mono font-semibold text-ink">
                        {formatCompactNumber(p.sharesOutstanding, locale)}
                        {sharesProv?.splitAdjustedFactor != null && "*"}
                      </dd>
                    </div>
                  </dl>

                  {secUrl && primaryProv && (
                    <a
                      href={secUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 w-full items-center justify-center rounded border border-bull-border bg-bull-bg px-3 font-mono text-xs font-semibold text-bull hover:underline"
                    >
                      {msg.viewRecord} ({primaryProv.form} • {primaryProv.filed}) ↗
                    </a>
                  )}
                </div>
              </details>
            );
          })}
        </div>

        {/* Desktop 9-Column Ledger Table with Sticky Date Column */}
        <div
          tabIndex={0}
          role="region"
          aria-label={msg.provenanceTitle}
          className="hidden overflow-x-auto focus:outline-2 focus:outline-bull md:block"
        >
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                <th className="sticky left-0 z-10 bg-surface py-3 pr-4 font-semibold">
                  {msg.colDate}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricRevenue}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricNetIncome}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricCash}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricOcf}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricFcf}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricDebt}
                </th>
                <th className="py-3 pr-4 text-right font-semibold">
                  {msg.metricShares}
                </th>
                <th className="py-3 text-right font-semibold">{msg.colFiling}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {rows.map((p) => {
                const primaryProv =
                  p.provenanceJson.revenue ??
                  p.provenanceJson.operatingCashFlow ??
                  p.provenanceJson.netIncome ??
                  p.provenanceJson.totalLiquidity;
                const secUrl = primaryProv
                  ? buildSecFilingUrl(cik, primaryProv.accn)
                  : null;
                const sharesProv = p.provenanceJson.sharesOutstanding;

                return (
                  <tr
                    key={`${p.periodType}-${p.periodEnd}`}
                    className="transition-colors hover:bg-subtle/45"
                  >
                    <td className="sticky left-0 z-10 tabular-nums whitespace-nowrap bg-surface py-3.5 pr-4 font-mono font-semibold text-ink">
                      {p.periodEnd}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.revenue, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.netIncome, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.totalLiquidity, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.operatingCashFlow, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.freeCashFlow, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactCurrency(p.totalDebt, currency, locale)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3.5 pr-4 text-right font-mono">
                      {formatCompactNumber(p.sharesOutstanding, locale)}
                      {sharesProv?.splitAdjustedFactor != null && (
                        <span
                          className="ml-0.5 text-xs text-muted"
                          aria-label={msg.splitAdjustedNote}
                        >
                          *
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3.5 text-right font-mono text-xs">
                      {secUrl && primaryProv ? (
                        <a
                          href={secUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-bull hover:underline"
                        >
                          {primaryProv.form} ↗
                        </a>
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
      </div>
    </section>
  );
}
