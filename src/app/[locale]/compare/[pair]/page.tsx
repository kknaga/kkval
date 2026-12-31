import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { HealthVerdict } from "@/db/schema";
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
  canonicalizeCompareTickers,
  parseCompareTickers,
} from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { CompanyBadge } from "@/components/CompanyBadge";
import { CompareBuilder } from "@/components/CompareBuilder";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{
    locale: string;
    pair: string;
  }>;
}

const VERDICT_BADGE_CLASS: Record<HealthVerdict, string> = {
  healthy: "border-bull-border bg-bull-bg text-bull",
  watch: "border-warn-border bg-warn-bg text-warn",
  high_risk: "border-warn-border bg-warn-bg text-warn",
  critical: "border-bear-border bg-bear-bg text-bear",
  excluded: "border-rule bg-subtle text-muted",
};

interface CompareMetricRow {
  label: string;
  values: string[];
  winnerIndex: number | null;
}

function pickUniqueWinner(
  nums: Array<number | null>,
  direction: "higher" | "lower",
): number | null {
  const valid = nums
    .map((val, idx) => ({ val, idx }))
    .filter(
      (entry): entry is { val: number; idx: number } =>
        entry.val !== null && !Number.isNaN(entry.val),
    );
  if (valid.length < 2) return null;

  let bestVal = valid[0].val;
  for (const item of valid) {
    if (
      direction === "higher" ? item.val > bestVal : item.val < bestVal
    ) {
      bestVal = item.val;
    }
  }
  const top = valid.filter((item) => item.val === bestVal);
  return top.length === 1 ? top[0].idx : null;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: rawLocale, pair } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const parsedTickers = parseCompareTickers(pair);
  const canonical = parsedTickers
    ? canonicalizeCompareTickers(parsedTickers)
    : null;

  if (!canonical) {
    return {
      title: `${msg.nav.compare} | kkval.com`,
      robots: { index: false, follow: false },
    };
  }

  const profiles = await Promise.all(
    canonical.tickers.map((t) =>
      getCompanyWithSnapshot(t, { allowOnDemand: true }),
    ),
  );
  const allFound = profiles.every(Boolean);
  const allIndexable =
    allFound && profiles.every((p) => Boolean(p?.company.isIndexable));
  const alternates = buildAbsoluteLocaleAlternates(
    `/compare/${canonical.slug}`,
    locale,
  );

  const isPair = canonical.tickers.length === 2;
  const title = isPair
    ? formatMessage(msg.meta.compareTitle, {
        tickerA: canonical.tickers[0],
        tickerB: canonical.tickers[1],
      })
    : `${formatMessage(msg.compare.multiHeading, {
        tickers: canonical.tickers.join(" vs "),
      })} | kkval.com`;

  const description = isPair
    ? formatMessage(msg.meta.compareDescription, {
        tickerA: canonical.tickers[0],
        tickerB: canonical.tickers[1],
      })
    : msg.compare.subheading;

  return {
    title,
    description,
    alternates,
    robots:
      !allFound
        ? { index: false, follow: false }
        : isPair && allIndexable
          ? undefined
          : { index: false, follow: true },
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
  const parsedTickers = parseCompareTickers(pair);
  const canonical = parsedTickers
    ? canonicalizeCompareTickers(parsedTickers)
    : null;
  if (!canonical) notFound();

  if (pair !== canonical.slug) {
    permanentRedirect(localizePath(`/compare/${canonical.slug}`, locale));
  }

  const profiles = await Promise.all(
    canonical.tickers.map((t) =>
      getCompanyWithSnapshot(t, { allowOnDemand: true }),
    ),
  );

  const missingTickers = canonical.tickers.filter((_, idx) => !profiles[idx]);

  if (missingTickers.length > 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:space-y-8 sm:px-8 sm:py-14">
        <header className="kk-double-rule-bottom space-y-2 pb-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {msg.home.compareHeading}
          </h1>
          <p className="rounded-md border border-warn-border bg-warn-bg px-4 py-3 text-sm font-medium text-warn">
            {formatMessage(msg.compare.missingTickers, {
              tickers: missingTickers.join(", "),
            })}
          </p>
        </header>

        <CompareBuilder
          key={canonical.tickers.join("-")}
          variant="hero"
          initialTickers={canonical.tickers}
          locale={locale}
          compareMsg={msg.compare}
        />

        <div>
          <Link
            href={localizePath("/compare", locale)}
            className="font-mono text-xs font-semibold tracking-wider uppercase text-bull hover:underline"
          >
            ← {msg.nav.compare}
          </Link>
        </div>
      </div>
    );
  }

  const resolved = profiles.map((p) => p!);
  const resolvedTickers = resolved.map((p) => p.company.ticker);

  const rows: CompareMetricRow[] = [
    {
      label: msg.screen.colVerdict,
      values: resolved.map((p) =>
        p.snapshot ? msg.verdict[p.snapshot.verdict] : "--",
      ),
      winnerIndex: null,
    },
    {
      label: msg.company.cashRunway,
      values: resolved.map((p) => {
        const s = p.snapshot;
        if (s?.isCashFlowPositive) return msg.company.cashFlowPositive;
        if (s?.cashRunwayMonths !== null && s?.cashRunwayMonths !== undefined) {
          return `${s.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`;
        }
        return "--";
      }),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => {
          const s = p.snapshot;
          if (!s) return null;
          if (s.isCashFlowPositive) return Number.POSITIVE_INFINITY;
          return s.cashRunwayMonths ?? null;
        }),
        "higher",
      ),
    },
    {
      label: msg.screen.colLiquidity,
      values: resolved.map((p) =>
        formatCompactCurrency(p.snapshot?.totalLiquidityUsd, "USD", locale),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.totalLiquidityUsd ?? null),
        "higher",
      ),
    },
    {
      label: msg.compare.metricNetCash,
      values: resolved.map((p) =>
        formatCompactCurrency(p.snapshot?.netCashUsd, "USD", locale),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.netCashUsd ?? null),
        "higher",
      ),
    },
    {
      label: msg.company.debtVsCash,
      values: resolved.map((p) =>
        p.snapshot?.debtToCashRatio != null
          ? `${p.snapshot.debtToCashRatio.toFixed(2)}x`
          : "--",
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.debtToCashRatio ?? null),
        "lower",
      ),
    },
    {
      label: msg.company.ttmFreeCashFlow,
      values: resolved.map((p) =>
        formatCompactCurrency(p.snapshot?.fcfTtmUsd, "USD", locale),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.fcfTtmUsd ?? null),
        "higher",
      ),
    },
    {
      label: msg.company.shareDilution1y,
      values: resolved.map((p) =>
        p.snapshot?.possibleReverseSplit
          ? msg.company.reverseSplitFlag
          : formatPercent(p.snapshot?.shareDilution1yPct),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) =>
          p.snapshot?.possibleReverseSplit
            ? null
            : (p.snapshot?.shareDilution1yPct ?? null),
        ),
        "lower",
      ),
    },
    {
      label: msg.company.shareDilution3y,
      values: resolved.map((p) =>
        p.snapshot?.possibleReverseSplit
          ? msg.company.reverseSplitFlag
          : formatPercent(p.snapshot?.shareDilution3yPct),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) =>
          p.snapshot?.possibleReverseSplit
            ? null
            : (p.snapshot?.shareDilution3yPct ?? null),
        ),
        "lower",
      ),
    },
    {
      label: msg.company.offeringFilings12m,
      values: resolved.map((p) => String(p.snapshot?.offeringFilings12m ?? 0)),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) =>
          p.snapshot ? p.snapshot.offeringFilings12m : null,
        ),
        "lower",
      ),
    },
    {
      label: `${msg.company.metricRevenue} (TTM USD)`,
      values: resolved.map((p) =>
        formatCompactCurrency(p.snapshot?.revenueTtmUsd, "USD", locale),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.revenueTtmUsd ?? null),
        "higher",
      ),
    },
    {
      label: msg.compare.metricRevGrowth,
      values: resolved.map((p) =>
        formatPercent(p.snapshot?.revenueGrowthYoyPct),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.revenueGrowthYoyPct ?? null),
        "higher",
      ),
    },
    {
      label: msg.compare.metricOpMargin,
      values: resolved.map((p) =>
        formatPercent(p.snapshot?.operatingMarginPct, false),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.operatingMarginPct ?? null),
        "higher",
      ),
    },
    {
      label: msg.compare.metricNetMargin,
      values: resolved.map((p) =>
        formatPercent(p.snapshot?.netMarginPct, false),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.netMarginPct ?? null),
        "higher",
      ),
    },
  ];

  const hasInsiderActivity = resolved.some(
    (p) =>
      p.snapshot?.insiderNetBuy90dUsd !== null &&
      p.snapshot?.insiderNetBuy90dUsd !== undefined &&
      p.snapshot.insiderNetBuy90dUsd !== 0,
  );
  if (hasInsiderActivity) {
    rows.push({
      label: msg.compare.metricInsider90d,
      values: resolved.map((p) =>
        formatCompactCurrency(p.snapshot?.insiderNetBuy90dUsd, "USD", locale),
      ),
      winnerIndex: pickUniqueWinner(
        resolved.map((p) => p.snapshot?.insiderNetBuy90dUsd ?? null),
        "higher",
      ),
    });
  }

  rows.push({
    label: msg.compare.metricInstitutions,
    values: resolved.map((p) =>
      String(p.snapshot?.topInstitutionalCount ?? 0),
    ),
    winnerIndex: pickUniqueWinner(
      resolved.map((p) =>
        p.snapshot ? p.snapshot.topInstitutionalCount : null,
      ),
      "higher",
    ),
  });

  const comparableCount = rows.filter((r) => r.winnerIndex !== null).length;
  const winCounts = resolved.map(
    (_, idx) => rows.filter((r) => r.winnerIndex === idx).length,
  );

  const headingText =
    resolvedTickers.length === 2
      ? formatMessage(msg.compare.heading, {
          tickerA: resolvedTickers[0],
          tickerB: resolvedTickers[1],
        })
      : formatMessage(msg.compare.multiHeading, {
          tickers: resolvedTickers.join(" vs "),
        });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:space-y-8 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {headingText}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {msg.compare.subheading}
        </p>
      </header>

      <CompareBuilder
        key={resolvedTickers.join("-")}
        variant="compact"
        initialTickers={resolvedTickers}
        locale={locale}
        compareMsg={msg.compare}
      />

      {/* Scorecard Strip */}
      <div
        className={`grid gap-3 ${
          resolved.length === 2
            ? "sm:grid-cols-2"
            : resolved.length === 3
              ? "sm:grid-cols-3"
              : "sm:grid-cols-2 lg:grid-cols-4"
        }`}
      >
        {resolved.map((prof, idx) => {
          const verdict = prof.snapshot?.verdict ?? "watch";
          return (
            <article
              key={prof.company.cik}
              className="flex flex-col justify-between gap-3 rounded-md border border-rule bg-surface p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2.5">
                <Link
                  href={localizePath(`/stock/${prof.company.ticker}`, locale)}
                  className="flex min-w-0 items-center gap-2.5 group"
                >
                  <CompanyBadge ticker={prof.company.ticker} size="md" />
                  <div className="min-w-0">
                    <div className="font-mono text-base font-bold text-bull group-hover:underline">
                      {prof.company.ticker}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {cleanCompanyName(prof.company.name) || prof.company.name}
                    </div>
                  </div>
                </Link>

                <span
                  className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${VERDICT_BADGE_CLASS[verdict]}`}
                >
                  {msg.verdict[verdict]}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-rule pt-2.5 font-mono text-xs">
                <span className="text-muted">
                  {msg.entityClass[prof.company.entityClass]}
                </span>
                {comparableCount > 0 && (
                  <span className="font-semibold text-bull tabular-nums">
                    {formatMessage(msg.compare.leadsCount, {
                      won: winCounts[idx],
                      total: comparableCount,
                    })}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <AdSlot variant="leaderboard" slotPosition="mid" />

      {/* Mobile Zero-Horizontal-Scroll Comparison Cards */}
      <div className="space-y-3 sm:hidden">
        <div className="sticky top-14 z-10 grid grid-cols-2 gap-2 rounded-md border border-rule-strong bg-surface/95 p-2.5 shadow-sm backdrop-blur-sm">
          {resolved.map((prof) => (
            <Link
              key={prof.company.cik}
              href={localizePath(`/stock/${prof.company.ticker}`, locale)}
              className="flex min-w-0 items-center gap-2 rounded border border-rule bg-page p-2"
            >
              <CompanyBadge ticker={prof.company.ticker} size="md" />
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold text-bull">
                  {prof.company.ticker}
                </div>
                <div className="truncate text-[10px] text-muted">
                  {cleanCompanyName(prof.company.name) || prof.company.name}
                </div>
              </div>
            </Link>
          ))}
        </div>

        {rows.map((r) => (
          <div
            key={r.label}
            className="rounded-md border border-rule bg-surface p-3.5"
          >
            <div className="font-mono text-[11px] font-semibold uppercase text-muted">
              {r.label}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {resolved.map((prof, idx) => {
                const isWinner = r.winnerIndex === idx;
                return (
                  <div
                    key={prof.company.cik}
                    className={`rounded border p-2.5 ${
                      isWinner
                        ? "border-bull-border bg-bull-bg"
                        : "border-rule bg-page/70"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted">
                      <span>{prof.company.ticker}</span>
                      {isWinner && (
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
                        isWinner ? "text-bull" : "text-ink"
                      }`}
                    >
                      {r.values[idx]}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Comparison Ledger */}
      <div
        tabIndex={0}
        role="region"
        aria-label={resolvedTickers.join(" vs ")}
        className="hidden overflow-x-auto rounded-md border border-rule bg-surface shadow-xs sm:block"
      >
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{headingText}</caption>
          <thead>
            <tr className="border-b border-brass-line/40 bg-board text-board-ink">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-board px-5 py-4 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink/80"
              >
                {msg.compare.metricCol}
              </th>
              {resolved.map((prof) => (
                <th key={prof.company.cik} scope="col" className="px-5 py-4 font-bold">
                  <div className="flex items-center gap-3">
                    <CompanyBadge ticker={prof.company.ticker} size="md" />
                    <div className="min-w-0">
                      <Link
                        href={localizePath(`/stock/${prof.company.ticker}`, locale)}
                        className="font-mono text-[#6ee7a8] hover:underline"
                      >
                        {prof.company.ticker}
                      </Link>
                      <div className="max-w-[160px] truncate text-xs font-normal text-board-ink/75">
                        {cleanCompanyName(prof.company.name) || prof.company.name}
                      </div>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr
                key={r.label}
                className="transition-colors hover:bg-subtle/45"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface px-5 py-3.5 text-left text-sm font-medium text-muted"
                >
                  {r.label}
                </th>
                {resolved.map((prof, idx) => {
                  const isWinner = r.winnerIndex === idx;
                  return (
                    <td
                      key={prof.company.cik}
                      className={`tabular-nums px-5 py-3.5 font-mono text-sm font-semibold ${
                        isWinner ? "text-bull" : "text-ink"
                      }`}
                    >
                      {r.values[idx]}
                      {isWinner && (
                        <span
                          className="ml-1.5 text-xs"
                          aria-label={msg.compare.winner}
                        >
                          ✓
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
