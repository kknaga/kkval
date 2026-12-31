"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { localizePath } from "@/lib/i18n/locales";
import type { RiskFeedMessages } from "@/lib/risk-feed/messages";
import type { RiskFeedRow } from "@/lib/queries/risk-feed";
import { WatchButton } from "@/components/WatchButton";
import type { HealthVerdict } from "@/db/schema";

interface RiskFeedTableProps {
  locale: string;
  rows: RiskFeedRow[];
  messages: RiskFeedMessages;
  showFilingColumns?: boolean;
}

function formatCompactUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "--";
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function formatRunway(row: RiskFeedRow): string {
  if (row.isCashFlowPositive) return "CF+";
  if (row.cashRunwayMonths === null || !Number.isFinite(row.cashRunwayMonths)) {
    return "--";
  }
  return `${row.cashRunwayMonths.toFixed(1)} mo`;
}

function formatDilution(row: RiskFeedRow): string {
  if (row.possibleReverseSplit) return "Rev Split";
  if (
    row.shareDilution1yPct === null ||
    !Number.isFinite(row.shareDilution1yPct)
  ) {
    return "--";
  }
  const sign = row.shareDilution1yPct > 0 ? "+" : "";
  return `${sign}${row.shareDilution1yPct.toFixed(1)}%`;
}

function verdictBadgeClasses(verdict: HealthVerdict | null): string {
  switch (verdict) {
    case "critical":
      return "border-[var(--accent-bear)]/35 bg-[var(--accent-bear)]/10 text-[var(--accent-bear)]";
    case "high_risk":
      return "border-[var(--accent-warn)]/40 bg-[var(--accent-warn)]/12 text-[var(--accent-warn)]";
    case "watch":
      return "border-[var(--accent-brass)]/35 bg-[var(--accent-brass)]/10 text-[var(--accent-brass)]";
    case "healthy":
      return "border-[var(--accent-bull)]/35 bg-[var(--accent-bull)]/10 text-[var(--accent-bull)]";
    default:
      return "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]";
  }
}

export function RiskFeedTable({
  locale,
  rows,
  messages,
  showFilingColumns = true,
}: RiskFeedTableProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={messages.home.heading}
      className="w-full overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
            <th className="py-2.5 pl-4 pr-3 font-medium whitespace-nowrap">
              {messages.columns.filingDate}
            </th>
            <th className="py-2.5 px-3 font-medium whitespace-nowrap">
              {messages.columns.ticker}
            </th>
            {showFilingColumns && (
              <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                {messages.columns.eventType}
              </th>
            )}
            <th className="py-2.5 px-3 font-medium whitespace-nowrap">
              {messages.columns.verdict}
            </th>
            <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
              {messages.columns.runway}
            </th>
            <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
              {messages.columns.dilution1y}
            </th>
            <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
              {messages.columns.liquidity}
            </th>
            <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
              {messages.columns.fcfTtm}
            </th>
            <th className="py-2.5 pl-3 pr-4 text-right font-medium whitespace-nowrap">
              {messages.columns.action}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map((row) => {
            const stockHref = localizePath(`/stock/${row.ticker}`, locale);
            const verdictLabel = row.verdict
              ? messages.verdicts[row.verdict]
              : "--";
            const dilutionBad =
              row.possibleReverseSplit ||
              (row.shareDilution1yPct !== null && row.shareDilution1yPct >= 10);
            const dilutionGood =
              !row.possibleReverseSplit &&
              row.shareDilution1yPct !== null &&
              row.shareDilution1yPct <= -1;
            const runwayShort =
              !row.isCashFlowPositive &&
              row.cashRunwayMonths !== null &&
              row.cashRunwayMonths < 12;

            return (
              <tr
                key={row.id}
                className="transition-colors hover:bg-[var(--bg-subtle)]/70"
              >
                <td className="py-3 pl-4 pr-3 font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                  {row.filedDate ?? "--"}
                </td>
                <td className="py-3 px-3 min-w-[180px] max-w-[260px]">
                  <Link
                    href={stockHref}
                    className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--text-primary)] group-hover:underline">
                        {row.ticker}
                      </span>
                      {row.exchange && (
                        <span className="rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] bg-[var(--bg-subtle)]">
                          {row.exchange}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-[var(--text-muted)] mt-0.5">
                      {row.name}
                    </div>
                  </Link>
                </td>
                {showFilingColumns && (
                  <td className="py-3 px-3 min-w-[190px] max-w-[280px]">
                    {row.form ? (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center rounded border border-[var(--accent-warn)]/35 bg-[var(--accent-warn)]/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--accent-warn)]">
                            {row.form}
                          </span>
                          {row.filingUrl && (
                            <a
                              href={row.filingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              {messages.actions.officialFiling}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        {row.filingDescription && (
                          <span className="truncate text-xs text-[var(--text-muted)]">
                            {row.filingDescription}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-mono uppercase text-[11px] text-[var(--text-primary)]">
                          {messages.entities[row.entityClass] ?? row.entityClass}
                        </span>
                        {row.offeringFilings12m > 0 && (
                          <span className="font-mono text-[11px] text-[var(--accent-warn)]">
                            {row.offeringFilings12m}x 12M
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                )}
                <td className="py-3 px-3 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${verdictBadgeClasses(row.verdict)}`}
                  >
                    {verdictLabel}
                  </span>
                </td>
                <td
                  className={`py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                    row.isCashFlowPositive
                      ? "text-[var(--accent-bull)] font-medium"
                      : runwayShort
                        ? "text-[var(--accent-bear)] font-semibold"
                        : "text-[var(--text-primary)]"
                  }`}
                >
                  {formatRunway(row)}
                </td>
                <td
                  className={`py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                    dilutionBad
                      ? "text-[var(--accent-bear)] font-medium"
                      : dilutionGood
                        ? "text-[var(--accent-bull)] font-medium"
                        : "text-[var(--text-primary)]"
                  }`}
                >
                  {formatDilution(row)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                  {formatCompactUsd(row.totalLiquidityUsd)}
                </td>
                <td
                  className={`py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                    row.fcfTtmUsd !== null && row.fcfTtmUsd < 0
                      ? "text-[var(--accent-bear)]"
                      : row.fcfTtmUsd !== null && row.fcfTtmUsd > 0
                        ? "text-[var(--accent-bull)]"
                        : "text-[var(--text-muted)]"
                  }`}
                >
                  {formatCompactUsd(row.fcfTtmUsd)}
                </td>
                <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                  <WatchButton
                    ticker={row.ticker}
                    watchLabel={messages.actions.watch}
                    watchingLabel={messages.actions.watching}
                    compact
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
