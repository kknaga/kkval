import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatPercent,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
import { formatMessage, getMessages } from "@/lib/i18n/messages";
import { getCompanyWithSnapshot } from "@/lib/queries/companies";
import {
  buildAbsoluteLocaleAlternates,
  buildSocialMetadata,
  canonicalizeComparePair,
  parseCompareSlug,
} from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { CompanyBadge } from "@/components/CompanyBadge";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{
    locale: string;
    pair: string;
  }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: rawLocale, pair } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const parsed = parseCompareSlug(pair);
  if (!parsed) {
    return {
      title: `${msg.nav.compare} | kkval.com`,
      robots: { index: false, follow: false },
    };
  }
  const { a, b, slug } = canonicalizeComparePair(parsed.rawA, parsed.rawB);
  const [profA, profB] = await Promise.all([
    getCompanyWithSnapshot(a, { allowOnDemand: true }),
    getCompanyWithSnapshot(b, { allowOnDemand: true }),
  ]);
  const bothIndexable = Boolean(
    profA?.company.isIndexable && profB?.company.isIndexable,
  );
  const alternates = buildAbsoluteLocaleAlternates(`/compare/${slug}`, locale);

  const title = formatMessage(msg.meta.compareTitle, { tickerA: a, tickerB: b });
  const description = formatMessage(msg.meta.compareDescription, {
    tickerA: a,
    tickerB: b,
  });

  return {
    title,
    description,
    alternates,
    robots: bothIndexable ? undefined : { index: false, follow: true },
    ...buildSocialMetadata({
      title,
      description,
      url: alternates.canonical,
      locale,
    }),
  };
}

export default async function ComparePairPage({ params }: PageProps) {
  const { locale: rawLocale, pair } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const msg = getMessages(locale);
  const parsed = parseCompareSlug(pair);
  if (!parsed) notFound();

  const { a, b, slug } = canonicalizeComparePair(parsed.rawA, parsed.rawB);
  if (pair !== slug) {
    permanentRedirect(localizePath(`/compare/${slug}`, locale));
  }

  const [profA, profB] = await Promise.all([
    getCompanyWithSnapshot(a, { allowOnDemand: true }),
    getCompanyWithSnapshot(b, { allowOnDemand: true }),
  ]);

  if (!profA || !profB) {
    notFound();
  }

  const sA = profA.snapshot;
  const sB = profB.snapshot;

  const rows: Array<{
    label: string;
    valA: string;
    valB: string;
    winner: "A" | "B" | null;
  }> = [
    {
      label: msg.company.cashRunway,
      valA: sA?.isCashFlowPositive
        ? msg.company.cashFlowPositive
        : sA?.cashRunwayMonths !== null && sA?.cashRunwayMonths !== undefined
          ? `${sA.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`
          : "—",
      valB: sB?.isCashFlowPositive
        ? msg.company.cashFlowPositive
        : sB?.cashRunwayMonths !== null && sB?.cashRunwayMonths !== undefined
          ? `${sB.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`
          : "—",
      winner:
        sA?.isCashFlowPositive && !sB?.isCashFlowPositive
          ? "A"
          : sB?.isCashFlowPositive && !sA?.isCashFlowPositive
            ? "B"
            : sA?.cashRunwayMonths != null && sB?.cashRunwayMonths != null
              ? sA.cashRunwayMonths > sB.cashRunwayMonths
                ? "A"
                : sB.cashRunwayMonths > sA.cashRunwayMonths
                  ? "B"
                  : null
              : null,
    },
    {
      label: msg.screen.colLiquidity,
      valA: formatCompactCurrency(sA?.totalLiquidityUsd, "USD", locale),
      valB: formatCompactCurrency(sB?.totalLiquidityUsd, "USD", locale),
      winner:
        sA?.totalLiquidityUsd != null && sB?.totalLiquidityUsd != null
          ? sA.totalLiquidityUsd > sB.totalLiquidityUsd
            ? "A"
            : sB.totalLiquidityUsd > sA.totalLiquidityUsd
              ? "B"
              : null
          : null,
    },
    {
      label: msg.company.ttmFreeCashFlow,
      valA: formatCompactCurrency(sA?.fcfTtmUsd, "USD", locale),
      valB: formatCompactCurrency(sB?.fcfTtmUsd, "USD", locale),
      winner:
        sA?.fcfTtmUsd != null && sB?.fcfTtmUsd != null
          ? sA.fcfTtmUsd > sB.fcfTtmUsd
            ? "A"
            : sB.fcfTtmUsd > sA.fcfTtmUsd
              ? "B"
              : null
          : null,
    },
    {
      label: msg.company.shareDilution1y,
      valA: sA?.possibleReverseSplit
        ? msg.company.reverseSplitFlag
        : formatPercent(sA?.shareDilution1yPct),
      valB: sB?.possibleReverseSplit
        ? msg.company.reverseSplitFlag
        : formatPercent(sB?.shareDilution1yPct),
      winner:
        !sA?.possibleReverseSplit &&
        !sB?.possibleReverseSplit &&
        sA?.shareDilution1yPct != null &&
        sB?.shareDilution1yPct != null
          ? sA.shareDilution1yPct < sB.shareDilution1yPct
            ? "A"
            : sB.shareDilution1yPct < sA.shareDilution1yPct
              ? "B"
              : null
          : null,
    },
    {
      label: msg.company.debtVsCash,
      valA: sA?.debtToCashRatio != null ? `${sA.debtToCashRatio.toFixed(2)}x` : "—",
      valB: sB?.debtToCashRatio != null ? `${sB.debtToCashRatio.toFixed(2)}x` : "—",
      winner:
        sA?.debtToCashRatio != null && sB?.debtToCashRatio != null
          ? sA.debtToCashRatio < sB.debtToCashRatio
            ? "A"
            : sB.debtToCashRatio < sA.debtToCashRatio
              ? "B"
              : null
          : null,
    },
    {
      label: msg.company.offeringFilings12m,
      valA: String(sA?.offeringFilings12m ?? 0),
      valB: String(sB?.offeringFilings12m ?? 0),
      winner:
        sA && sB
          ? sA.offeringFilings12m < sB.offeringFilings12m
            ? "A"
            : sB.offeringFilings12m < sA.offeringFilings12m
              ? "B"
              : null
          : null,
    },
    {
      label: `${msg.company.metricRevenue} (TTM USD)`,
      valA: formatCompactCurrency(sA?.revenueTtmUsd, "USD", locale),
      valB: formatCompactCurrency(sB?.revenueTtmUsd, "USD", locale),
      winner:
        sA?.revenueTtmUsd != null && sB?.revenueTtmUsd != null
          ? sA.revenueTtmUsd > sB.revenueTtmUsd
            ? "A"
            : sB.revenueTtmUsd > sA.revenueTtmUsd
              ? "B"
              : null
          : null,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {formatMessage(msg.compare.heading, {
            tickerA: profA.company.ticker,
            tickerB: profB.company.ticker,
          })}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {msg.compare.subheading}
        </p>
      </header>

      <AdSlot variant="leaderboard" />

      {/* Mobile Zero-Horizontal-Scroll Comparison Cards */}
      <div className="space-y-3 sm:hidden">
        <div className="sticky top-14 z-10 grid grid-cols-2 gap-2.5 rounded-md border border-rule-strong bg-surface/95 p-3 shadow-sm backdrop-blur-sm">
          <Link
            href={localizePath(`/stock/${profA.company.ticker}`, locale)}
            className="flex min-w-0 items-center gap-2.5 rounded border border-rule bg-page p-2"
          >
            <CompanyBadge ticker={profA.company.ticker} size="md" />
            <div className="min-w-0">
              <div className="font-mono text-sm font-bold text-bull">
                {profA.company.ticker}
              </div>
              <div className="truncate text-[11px] text-muted">
                {cleanCompanyName(profA.company.name) || profA.company.name}
              </div>
            </div>
          </Link>

          <Link
            href={localizePath(`/stock/${profB.company.ticker}`, locale)}
            className="flex min-w-0 items-center gap-2.5 rounded border border-rule bg-page p-2"
          >
            <CompanyBadge ticker={profB.company.ticker} size="md" />
            <div className="min-w-0">
              <div className="font-mono text-sm font-bold text-bull">
                {profB.company.ticker}
              </div>
              <div className="truncate text-[11px] text-muted">
                {cleanCompanyName(profB.company.name) || profB.company.name}
              </div>
            </div>
          </Link>
        </div>

        {rows.map((r) => (
          <div
            key={r.label}
            className="rounded-md border border-rule bg-surface p-3.5"
          >
            <div className="font-mono text-[11px] font-semibold uppercase text-muted">
              {r.label}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <div
                className={`rounded border p-2.5 ${
                  r.winner === "A"
                    ? "border-bull-border bg-bull-bg"
                    : "border-rule bg-page/70"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-muted">
                  <span>{profA.company.ticker}</span>
                  {r.winner === "A" && (
                    <span
                      aria-label={msg.compare.winner}
                      className="font-bold text-bull"
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div
                  className={`tabular-nums mt-0.5 font-mono text-sm font-bold ${
                    r.winner === "A" ? "text-bull" : "text-ink"
                  }`}
                >
                  {r.valA}
                </div>
              </div>

              <div
                className={`rounded border p-2.5 ${
                  r.winner === "B"
                    ? "border-bull-border bg-bull-bg"
                    : "border-rule bg-page/70"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-muted">
                  <span>{profB.company.ticker}</span>
                  {r.winner === "B" && (
                    <span
                      aria-label={msg.compare.winner}
                      className="font-bold text-bull"
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div
                  className={`tabular-nums mt-0.5 font-mono text-sm font-bold ${
                    r.winner === "B" ? "text-bull" : "text-ink"
                  }`}
                >
                  {r.valB}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Comparison Ledger */}
      <div
        tabIndex={0}
        role="region"
        aria-label={`${profA.company.ticker} vs ${profB.company.ticker}`}
        className="hidden overflow-x-auto rounded-md border border-rule bg-surface shadow-xs sm:block"
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-brass-line/40 bg-board text-board-ink">
              <th className="px-5 py-4 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink/80">
                {msg.compare.metricCol}
              </th>
              <th className="px-5 py-4 font-bold">
                <div className="flex items-center gap-3">
                  <CompanyBadge ticker={profA.company.ticker} size="md" />
                  <div>
                    <Link
                      href={localizePath(`/stock/${profA.company.ticker}`, locale)}
                      className="font-mono text-[#6ee7a8] hover:underline"
                    >
                      {profA.company.ticker}
                    </Link>
                    <div className="text-xs font-normal text-board-ink/75">
                      {cleanCompanyName(profA.company.name) || profA.company.name}
                    </div>
                  </div>
                </div>
              </th>
              <th className="px-5 py-4 font-bold">
                <div className="flex items-center gap-3">
                  <CompanyBadge ticker={profB.company.ticker} size="md" />
                  <div>
                    <Link
                      href={localizePath(`/stock/${profB.company.ticker}`, locale)}
                      className="font-mono text-[#6ee7a8] hover:underline"
                    >
                      {profB.company.ticker}
                    </Link>
                    <div className="text-xs font-normal text-board-ink/75">
                      {cleanCompanyName(profB.company.name) || profB.company.name}
                    </div>
                  </div>
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr
                key={r.label}
                className="transition-colors hover:bg-subtle/45"
              >
                <td className="px-5 py-4 text-sm font-medium text-muted">
                  {r.label}
                </td>
                <td
                  className={`tabular-nums px-5 py-4 font-mono text-sm font-semibold ${
                    r.winner === "A" ? "text-bull" : "text-ink"
                  }`}
                >
                  {r.valA}
                  {r.winner === "A" && (
                    <span className="ml-1.5 text-xs" aria-label={msg.compare.winner}>
                      ✓
                    </span>
                  )}
                </td>
                <td
                  className={`tabular-nums px-5 py-4 font-mono text-sm font-semibold ${
                    r.winner === "B" ? "text-bull" : "text-ink"
                  }`}
                >
                  {r.valB}
                  {r.winner === "B" && (
                    <span className="ml-1.5 text-xs" aria-label={msg.compare.winner}>
                      ✓
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
