import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cleanCompanyName, formatTradeImpact } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  getOgLocale,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
import { formatMessage, getMessages } from "@/lib/i18n/messages";
import { getFullCompanyProfile } from "@/lib/queries/companies";
import { buildSecFilingUrl } from "@/lib/sec/client";
import {
  absoluteUrl,
  buildAbsoluteLocaleAlternates,
  canonicalizeComparePair,
  KKSTAKE_URL,
  serializeJsonLd,
} from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { CompanyBadge } from "@/components/CompanyBadge";
import { ComparePicker } from "@/components/ComparePicker";
import { FinancialCharts, type FinancialChartPeriod } from "@/components/FinancialCharts";
import { HealthCheckCard } from "@/components/HealthCheckCard";
import { ProvenanceTable } from "@/components/ProvenanceTable";

import type { FinancialPeriodRow } from "@/db/schema";

export const revalidate = 3600;

function toChartPeriod(p: FinancialPeriodRow): FinancialChartPeriod {
  return {
    periodEnd: p.periodEnd,
    periodType: p.periodType,
    isDecumulated: p.isDecumulated,
    revenue: p.revenue,
    grossProfit: p.grossProfit,
    netIncome: p.netIncome,
    totalLiquidity: p.totalLiquidity,
    totalDebt: p.totalDebt,
    operatingCashFlow: p.operatingCashFlow,
    capex: p.capex,
    freeCashFlow: p.freeCashFlow,
    sharesOutstanding: p.sharesOutstanding,
  };
}

interface PageProps {
  params: Promise<{
    locale: string;
    ticker: string;
  }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: rawLocale, ticker: rawTicker } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const profile = await getFullCompanyProfile(rawTicker, {
    allowOnDemand: true,
  });

  if (!profile) {
    return {
      title: `${rawTicker.toUpperCase()} | kkval.com`,
      robots: { index: false, follow: false },
    };
  }

  const { company, snapshot } = profile;
  const currency = company.reportingCurrency || "USD";
  const basePath = `/stock/${company.ticker}`;
  const alternates = buildAbsoluteLocaleAlternates(basePath, locale);
  const title = formatMessage(msg.meta.companyTitle, {
    ticker: company.ticker,
    name: company.name,
  });

  const metricSnippets: string[] = [];
  if (snapshot) {
    if (snapshot.isCashFlowPositive) {
      metricSnippets.push(msg.company.cashFlowPositive);
    } else if (snapshot.cashRunwayMonths !== null) {
      metricSnippets.push(
        `${msg.company.cashRunway}: ~${snapshot.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`,
      );
    }
    if (snapshot.totalLiquidityNative !== null || snapshot.totalLiquidityUsd !== null) {
      metricSnippets.push(
        `${msg.company.totalLiquidity}: ${formatCompactCurrency(
          snapshot.totalLiquidityNative ?? snapshot.totalLiquidityUsd,
          currency,
          locale,
        )}`,
      );
    }
    if (!snapshot.possibleReverseSplit && snapshot.shareDilution1yPct !== null) {
      metricSnippets.push(
        `${msg.company.shareDilution1y}: ${formatPercent(snapshot.shareDilution1yPct)}`,
      );
    }
  }

  const baseDesc = formatMessage(msg.meta.companyDescription, {
    ticker: company.ticker,
    name: company.name,
  });
  const description =
    metricSnippets.length > 0
      ? `${metricSnippets.join(" • ")}. ${baseDesc}`
      : baseDesc;

  return {
    title,
    description,
    alternates,
    robots: company.isIndexable ? undefined : { index: false, follow: true },
    openGraph: {
      type: "article",
      siteName: "kkval.com",
      locale: getOgLocale(locale),
      url: alternates.canonical,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function StockPage({ params }: PageProps) {
  const { locale: rawLocale, ticker: rawTicker } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const msg = getMessages(locale);
  const profile = await getFullCompanyProfile(rawTicker, {
    allowOnDemand: true,
  });
  if (!profile) {
    notFound();
  }

  const { company, snapshot, annual, quarterly, insiders, institutions, filings, peers } =
    profile;

  // Redirect lowercase or secondary warrant tickers to canonical uppercase URL
  if (rawTicker !== company.ticker) {
    permanentRedirect(localizePath(`/stock/${company.ticker}`, locale));
  }

  const currency = company.reportingCurrency || "USD";
  const displayCompanyName = cleanCompanyName(company.name) || company.name;
  const openMarketInsiders = insiders.filter((tx) => tx.isOpenMarket);
  const shownInsiders =
    openMarketInsiders.length > 0 ? openMarketInsiders : insiders.slice(0, 15);
  const topInsiders = shownInsiders.slice(0, 15);
  const mobilePrimaryInsiders = topInsiders.slice(0, 5);
  const mobileExtraInsiders = topInsiders.slice(5);
  const topInstitutions = institutions.slice(0, 15);
  const mobilePrimaryFunds = topInstitutions.slice(0, 5);
  const mobileExtraFunds = topInstitutions.slice(5);
  const topFilings = filings.slice(0, 12);
  const mobilePrimaryFilings = topFilings.slice(0, 6);
  const mobileExtraFilings = topFilings.slice(6);

  const runwayFaqAnswer =
    company.entityClass === "spac" || company.entityClass === "financial"
      ? msg.company.notApplicableSector
      : snapshot?.isCashFlowPositive
        ? `${company.name} (${company.ticker}) ${msg.company.cashFlowPositive} (${formatCompactCurrency(snapshot.totalLiquidityNative ?? snapshot.totalLiquidityUsd, currency, locale)}).`
        : snapshot?.cashRunwayMonths !== null && snapshot?.cashRunwayMonths !== undefined
          ? `~${snapshot.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix} (${formatCompactCurrency(snapshot.totalLiquidityNative ?? snapshot.totalLiquidityUsd, currency, locale)}).`
          : "—";

  const dilutionFaqAnswer = snapshot?.possibleReverseSplit
    ? msg.company.reverseSplitFlag
    : `${formatPercent(snapshot?.shareDilution1yPct)} (${msg.company.offeringFilings12m}: ${snapshot?.offeringFilings12m ?? 0}).`;

  const insiderFaqAnswer = `${snapshot?.insiderBuyCount90d ?? 0} ${msg.company.insiderBuy} / ${snapshot?.insiderSellCount90d ?? 0} ${msg.company.insiderSell} (90d).`;

  const faqItems = [
    {
      q: `${company.ticker} — ${msg.company.cashRunway}?`,
      a: runwayFaqAnswer,
    },
    {
      q: `${company.ticker} — ${msg.company.shareDilution1y}?`,
      a: dilutionFaqAnswer,
    },
    {
      q: `${company.ticker} — ${msg.company.insidersTitle}?`,
      a: insiderFaqAnswer,
    },
  ];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Corporation",
      name: company.name,
      tickerSymbol: company.ticker,
      url: absoluteUrl(localizePath(`/stock/${company.ticker}`, locale)),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "kkval.com",
          item: absoluteUrl(localizePath("/", locale)),
        },
        {
          "@type": "ListItem",
          position: 2,
          name: company.ticker,
          item: absoluteUrl(localizePath(`/stock/${company.ticker}`, locale)),
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqItems.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ];

  const sectionJumps = [
    ...(snapshot ? [{ href: "#health", label: msg.company.overviewSection }] : []),
    { href: "#charts", label: msg.company.chartsSection },
    { href: "#insiders", label: msg.company.insidersSection },
    { href: "#funds", label: msg.company.fundsSection },
    ...(annual.length > 0 || quarterly.length > 0
      ? [{ href: "#provenance", label: msg.company.provenanceSection }]
      : []),
    ...(filings.length > 0
      ? [{ href: "#filings", label: msg.company.filingsSection }]
      : []),
  ];

  const renderMobileInsiderCard = (tx: (typeof topInsiders)[number]) => {
    const isBuy = tx.transactionCode === "P";
    const isSell = tx.transactionCode === "S";
    const badgeLabel = isBuy
      ? msg.company.insiderBuy
      : isSell
        ? msg.company.insiderSell
        : `${msg.company.insiderOther} (${tx.transactionCode})`;
    const badgeClass = isBuy
      ? "border border-bull-border bg-bull-bg text-bull"
      : isSell
        ? "border border-bear-border bg-bear-bg text-bear"
        : "border border-rule bg-subtle text-muted";
    const impact =
      isBuy || isSell
        ? formatTradeImpact({
            action: isBuy ? "P" : "S",
            shares: tx.shares,
            sharesAfter: tx.sharesAfter,
          })
        : null;

    return (
      <div
        key={tx.id}
        className="rounded-md border border-rule bg-page/75 p-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-ink">
              {tx.ownerName}
            </div>
            {tx.ownerTitle && (
              <div className="truncate text-xs text-muted">{tx.ownerTitle}</div>
            )}
          </div>
          <span
            className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${badgeClass}`}
          >
            {isBuy ? "▲ " : isSell ? "▼ " : ""}
            {badgeLabel}
          </span>
        </div>

        <div className="mt-2.5 flex items-end justify-between gap-3">
          <div className="font-mono text-xs text-muted">
            <span className="tabular-nums">
              {tx.transactionDate || tx.filingDate}
            </span>
            {" • "}
            <span className="tabular-nums">
              {formatCompactNumber(tx.shares, locale)} {msg.company.colShares}
            </span>
          </div>
          <div className="tabular-nums text-right font-mono text-sm">
            {impact ? (
              <>
                <div className={`font-bold ${isBuy ? "text-bull" : "text-bear"}`}>
                  {impact}
                </div>
                <div className="text-xs text-muted">
                  {formatCompactCurrency(tx.totalValueUsd, "USD", locale)}
                </div>
              </>
            ) : (
              <span className="font-semibold text-ink">
                {formatCompactCurrency(tx.totalValueUsd, "USD", locale)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-2.5 border-t border-rule pt-2">
          <a
            href={buildSecFilingUrl(company.cik, tx.accn, tx.primaryDocument)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center rounded border border-rule bg-surface px-3 font-mono text-xs font-semibold text-bull hover:border-bull"
          >
            {msg.company.viewRecord} ↗
          </a>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:space-y-10 sm:px-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      {/* Company Dossier Header Card */}
      <header className="kk-double-rule-top rounded-md border-x border-b border-rule bg-surface p-4 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:gap-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-5">
            <CompanyBadge ticker={company.ticker} size="responsive" />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-4xl">
                <span className="font-mono text-bull">{company.ticker}</span>{" "}
                <span className="text-brass" aria-hidden="true">
                  —
                </span>{" "}
                {displayCompanyName}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted sm:mt-3">
                {company.exchange && (
                  <span className="rounded border border-rule bg-subtle/70 px-2.5 py-1 font-semibold text-ink">
                    {company.exchange}
                  </span>
                )}
                <span className="rounded border border-rule bg-subtle/70 px-2.5 py-1 font-semibold text-ink">
                  {currency}
                </span>
                {snapshot?.summaryDataJson.latestPeriodEnd && (
                  <span className="hidden sm:inline">
                    {msg.company.latestXbrlPeriod}:{" "}
                    {snapshot.summaryDataJson.latestPeriodEnd}
                  </span>
                )}
                {company.lastFilingDate && (
                  <span className="hidden sm:inline">
                    {msg.company.latestReportLabel}: {company.lastFilingDate}
                  </span>
                )}
              </div>

              {/* Mobile progressive disclosure for secondary period metadata */}
              {(snapshot?.summaryDataJson.latestPeriodEnd ||
                company.lastFilingDate) && (
                <details className="mt-2 sm:hidden">
                  <summary className="inline-flex min-h-9 cursor-pointer items-center font-mono text-xs font-medium text-muted">
                    {snapshot?.summaryDataJson.latestPeriodEnd
                      ? `${msg.company.latestXbrlPeriod}: ${snapshot.summaryDataJson.latestPeriodEnd}`
                      : `${msg.company.latestReportLabel}: ${company.lastFilingDate}`}
                  </summary>
                  <div className="mt-1 space-y-1 font-mono text-xs text-muted">
                    {company.lastFilingDate && (
                      <div>
                        {msg.company.latestReportLabel}: {company.lastFilingDate}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>
          </div>

          <div className="flex w-full flex-col items-stretch gap-2.5 sm:w-auto sm:items-start sm:gap-3 lg:items-end">
            <ComparePicker
              baseTicker={company.ticker}
              locale={locale}
              label={msg.company.compareWith}
              placeholder={msg.company.comparePlaceholder}
              buttonLabel={msg.company.compareGo}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={localizePath(`/calculator?ticker=${company.ticker}`, locale)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-brass-line/60 bg-subtle px-4 py-2 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:text-bull sm:min-h-0 sm:flex-initial"
              >
                {formatMessage(msg.company.valueInCalculator, {
                  ticker: company.ticker,
                })}{" "}
                →
              </Link>
              <a
                href={`${KKSTAKE_URL}/company/${company.ticker}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-bull-border bg-bull-bg px-4 py-2 font-mono text-xs font-semibold text-bull transition-colors hover:underline sm:min-h-0 sm:flex-initial"
              >
                {company.ticker} {msg.company.insidersTitle} on kkstake.com →
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Section Jump Strip */}
      <nav
        aria-label={msg.company.jumpToSection}
        className="flex gap-2 overflow-x-auto pb-1 no-scrollbar md:hidden"
      >
        {sectionJumps.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="inline-flex min-h-10 shrink-0 items-center rounded border border-rule bg-surface px-3.5 font-mono text-xs font-semibold text-ink whitespace-nowrap transition-colors hover:border-bull hover:text-bull"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Health Check Above the Fold */}
      {snapshot && (
        <HealthCheckCard
          company={company}
          snapshot={snapshot}
          locale={locale}
        />
      )}

      <AdSlot variant="leaderboard" />

      {/* Charts */}
      <FinancialCharts
        annual={annual.slice(0, 8).map(toChartPeriod)}
        quarterly={quarterly.slice(0, 12).map(toChartPeriod)}
        currency={currency}
        locale={locale}
        labels={{
          title: msg.company.chartsTitle,
          annual: msg.company.annual,
          quarterly: msg.company.quarterly,
          revenueAndIncome: msg.company.revenueAndIncome,
          cashVsDebt: msg.company.cashVsDebt,
          cashFlowAndFcf: msg.company.cashFlowAndFcf,
          shareCountTrend: msg.company.shareCountTrend,
          revenue: msg.company.metricRevenue,
          netIncome: msg.company.metricNetIncome,
          cash: msg.company.metricCash,
          debt: msg.company.metricDebt,
          ocf: msg.company.metricOcf,
          fcf: msg.company.metricFcf,
          shares: msg.company.metricShares,
          showAllCharts: msg.company.showAllCharts,
          singleChartView: msg.company.singleChartView,
          tapBarHint: msg.company.tapBarHint,
        }}
      />

      <AdSlot variant="in-article" />

      {/* Insiders & Institutional Funds */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          id="insiders"
          className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
                {msg.company.insidersTitle}
              </h2>
              <span className="text-xs text-board-ink/75">
                {openMarketInsiders.length > 0
                  ? msg.company.openMarketOnly
                  : msg.company.includeAllTx}
              </span>
            </div>
            <a
              href={`${KKSTAKE_URL}/company/${company.ticker}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs font-semibold text-[#e7c473] hover:underline"
            >
              kkstake.com →
            </a>
          </div>

          <div className="p-4 sm:p-6">
            {topInsiders.length === 0 ? (
              <p className="py-6 text-sm text-muted">{msg.company.noInsiders}</p>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-2.5 md:hidden">
                  {mobilePrimaryInsiders.map(renderMobileInsiderCard)}

                  {mobileExtraInsiders.length > 0 && (
                    <details className="pt-1">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center font-mono text-xs font-semibold text-bull">
                        {formatMessage(msg.company.showMoreRows, {
                          count: mobileExtraInsiders.length,
                        })}
                      </summary>
                      <div className="mt-2.5 space-y-2.5">
                        {mobileExtraInsiders.map(renderMobileInsiderCard)}
                      </div>
                    </details>
                  )}
                </div>

                {/* Desktop Table */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={msg.company.insidersTitle}
                  className="hidden overflow-x-auto md:block"
                >
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                        <th className="py-2.5 pr-3 font-semibold">{msg.company.colDate}</th>
                        <th className="py-2.5 pr-3 font-semibold">{msg.company.colInsider}</th>
                        <th className="py-2.5 pr-3 font-semibold">{msg.company.colType}</th>
                        <th className="py-2.5 pr-3 text-right font-semibold">{msg.company.colShares}</th>
                        <th className="py-2.5 pr-3 text-right font-semibold">{msg.company.colValue}</th>
                        <th className="py-2.5 text-right font-semibold">{msg.company.colFiling}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {topInsiders.map((tx) => {
                        const isBuy = tx.transactionCode === "P";
                        const isSell = tx.transactionCode === "S";
                        const badgeLabel = isBuy
                          ? msg.company.insiderBuy
                          : isSell
                            ? msg.company.insiderSell
                            : `${msg.company.insiderOther} (${tx.transactionCode})`;
                        const badgeClass = isBuy
                          ? "border border-bull-border bg-bull-bg text-bull"
                          : isSell
                            ? "border border-bear-border bg-bear-bg text-bear"
                            : "border border-rule bg-subtle text-muted";
                        const impact =
                          isBuy || isSell
                            ? formatTradeImpact({
                                action: isBuy ? "P" : "S",
                                shares: tx.shares,
                                sharesAfter: tx.sharesAfter,
                              })
                            : null;

                        return (
                          <tr
                            key={tx.id}
                            className="transition-colors hover:bg-subtle/45"
                          >
                            <td className="tabular-nums whitespace-nowrap py-3 pr-3 font-mono text-xs text-muted">
                              {tx.transactionDate || tx.filingDate}
                            </td>
                            <td className="max-w-[160px] truncate py-3 pr-3">
                              <div className="truncate font-medium text-ink">
                                {tx.ownerName}
                              </div>
                              {tx.ownerTitle && (
                                <div className="truncate text-xs text-muted">
                                  {tx.ownerTitle}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3">
                              <span
                                className={`inline-block rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${badgeClass}`}
                              >
                                {isBuy ? "▲ " : isSell ? "▼ " : ""}
                                {badgeLabel}
                              </span>
                            </td>
                            <td className="tabular-nums whitespace-nowrap py-3 pr-3 text-right font-mono">
                              {formatCompactNumber(tx.shares, locale)}
                            </td>
                            <td className="tabular-nums whitespace-nowrap py-3 pr-3 text-right font-mono">
                              {impact ? (
                                <>
                                  <div className={`font-bold ${isBuy ? "text-bull" : "text-bear"}`}>
                                    {impact}
                                  </div>
                                  <div className="text-xs text-muted">
                                    {formatCompactCurrency(tx.totalValueUsd, "USD", locale)}
                                  </div>
                                </>
                              ) : (
                                formatCompactCurrency(tx.totalValueUsd, "USD", locale)
                              )}
                            </td>
                            <td className="whitespace-nowrap py-3 text-right font-mono text-xs">
                              <a
                                href={buildSecFilingUrl(
                                  company.cik,
                                  tx.accn,
                                  tx.primaryDocument,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-bull hover:underline"
                              >
                                {msg.company.viewRecord} ↗
                              </a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>

        <section
          id="funds"
          className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs"
        >
          <div className="border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
            <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
              {msg.company.fundsTitle}
            </h2>
          </div>

          <div className="p-4 sm:p-6">
            {topInstitutions.length === 0 ? (
              <p className="py-6 text-sm text-muted">{msg.company.noFunds}</p>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-2.5 md:hidden">
                  {mobilePrimaryFunds.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-md border border-rule bg-page/75 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                          {h.managerName}
                          {h.putCall ? ` (${h.putCall})` : ""}
                        </div>
                        <div className="tabular-nums shrink-0 font-mono text-sm font-bold text-ink">
                          {formatCompactCurrency(h.valueUsd, "USD", locale)}
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-xs text-muted">
                        <span className="tabular-nums">
                          {formatCompactNumber(h.shares, locale)}{" "}
                          {msg.company.colShares}
                        </span>
                        <span className="tabular-nums">{h.quarterEnd}</span>
                      </div>
                    </div>
                  ))}

                  {mobileExtraFunds.length > 0 && (
                    <details className="pt-1">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center font-mono text-xs font-semibold text-bull">
                        {formatMessage(msg.company.showMoreRows, {
                          count: mobileExtraFunds.length,
                        })}
                      </summary>
                      <div className="mt-2.5 space-y-2.5">
                        {mobileExtraFunds.map((h) => (
                          <div
                            key={h.id}
                            className="rounded-md border border-rule bg-page/75 p-3.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                                {h.managerName}
                                {h.putCall ? ` (${h.putCall})` : ""}
                              </div>
                              <div className="tabular-nums shrink-0 font-mono text-sm font-bold text-ink">
                                {formatCompactCurrency(h.valueUsd, "USD", locale)}
                              </div>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between font-mono text-xs text-muted">
                              <span className="tabular-nums">
                                {formatCompactNumber(h.shares, locale)}{" "}
                                {msg.company.colShares}
                              </span>
                              <span className="tabular-nums">{h.quarterEnd}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>

                {/* Desktop Table */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={msg.company.fundsTitle}
                  className="hidden overflow-x-auto md:block"
                >
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                        <th className="py-2.5 pr-3 font-semibold">{msg.company.colManager}</th>
                        <th className="py-2.5 pr-3 text-right font-semibold">{msg.company.colShares}</th>
                        <th className="py-2.5 pr-3 text-right font-semibold">
                          {msg.company.colPositionValue}
                        </th>
                        <th className="py-2.5 text-right font-semibold">{msg.company.colQuarter}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {topInstitutions.map((h) => (
                        <tr
                          key={h.id}
                          className="transition-colors hover:bg-subtle/45"
                        >
                          <td className="max-w-[200px] truncate py-3 pr-3 font-medium text-ink">
                            {h.managerName}
                            {h.putCall ? ` (${h.putCall})` : ""}
                          </td>
                          <td className="tabular-nums whitespace-nowrap py-3 pr-3 text-right font-mono">
                            {formatCompactNumber(h.shares, locale)}
                          </td>
                          <td className="tabular-nums whitespace-nowrap py-3 pr-3 text-right font-mono font-semibold text-ink">
                            {formatCompactCurrency(h.valueUsd, "USD", locale)}
                          </td>
                          <td className="tabular-nums whitespace-nowrap py-3 text-right font-mono text-xs text-muted">
                            {h.quarterEnd}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Multi-Year Financial Ledger */}
      <ProvenanceTable
        cik={company.cik}
        periods={annual.length > 0 ? annual : quarterly}
        currency={currency}
        locale={locale}
        msg={msg.company}
      />

      {/* Recent Company Reports & Dilution Alerts */}
      {topFilings.length > 0 && (
        <section
          id="filings"
          className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-7"
        >
          <div className="kk-double-rule-bottom pb-2.5">
            <h2 className="font-display text-xl font-bold text-ink">
              {msg.company.filingsTitle}
            </h2>
          </div>
          <div className="mt-4 grid gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {mobilePrimaryFilings.map((f) => (
              <a
                key={f.accn}
                href={buildSecFilingUrl(company.cik, f.accn, f.primaryDocument)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-rule bg-page/60 px-4 py-3 text-sm transition-colors hover:border-bull hover:bg-bull-bg/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono font-bold text-ink">{f.form}</span>
                  {f.isDilutionFiling && (
                    <span className="rounded border border-warn-border bg-warn-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-warn">
                      {msg.company.dilutionBadge}
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 font-mono text-xs text-muted">
                  {f.filingDate}
                </span>
              </a>
            ))}
            {mobileExtraFilings.map((f) => (
              <a
                key={`${f.accn}-desktop`}
                href={buildSecFilingUrl(company.cik, f.accn, f.primaryDocument)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-12 items-center justify-between gap-3 rounded-md border border-rule bg-page/60 px-4 py-3 text-sm transition-colors hover:border-bull hover:bg-bull-bg/40 sm:flex"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono font-bold text-ink">{f.form}</span>
                  {f.isDilutionFiling && (
                    <span className="rounded border border-warn-border bg-warn-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-warn">
                      {msg.company.dilutionBadge}
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 font-mono text-xs text-muted">
                  {f.filingDate}
                </span>
              </a>
            ))}
          </div>

          {mobileExtraFilings.length > 0 && (
            <details className="mt-3 sm:hidden">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-mono text-xs font-semibold text-bull">
                {formatMessage(msg.company.showMoreRows, {
                  count: mobileExtraFilings.length,
                })}
              </summary>
              <div className="mt-2.5 grid gap-2.5">
                {mobileExtraFilings.map((f) => (
                  <a
                    key={`${f.accn}-mobile`}
                    href={buildSecFilingUrl(company.cik, f.accn, f.primaryDocument)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-rule bg-page/60 px-4 py-3 text-sm transition-colors hover:border-bull"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-bold text-ink">{f.form}</span>
                      {f.isDilutionFiling && (
                        <span className="rounded border border-warn-border bg-warn-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-warn">
                          {msg.company.dilutionBadge}
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums shrink-0 font-mono text-xs text-muted">
                      {f.filingDate}
                    </span>
                  </a>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {/* Peer Comparisons */}
      {peers.length > 0 && (
        <section className="space-y-4">
          <div className="kk-double-rule-bottom pb-2.5">
            <h2 className="font-display text-xl font-bold text-ink">
              {msg.company.peerCompareTitle}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
            {peers.map((p) => {
              const { slug } = canonicalizeComparePair(company.ticker, p.ticker);
              return (
                <Link
                  key={p.ticker}
                  href={localizePath(`/compare/${slug}`, locale)}
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-rule bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-bull hover:bg-bull-bg/40"
                >
                  <span className="shrink-0 font-mono text-bull">
                    {company.ticker} <span className="text-brass">vs</span> {p.ticker}
                  </span>
                  <span className="truncate font-normal text-muted">
                    {cleanCompanyName(p.name) || p.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Collapsible Visible FAQ matching FAQPage JSON-LD */}
      <section className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-7">
        <div className="kk-double-rule-bottom pb-2.5">
          <h2 className="font-display text-xl font-bold text-ink">
            {msg.company.faqTitle}
          </h2>
        </div>
        <div className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-3 sm:gap-4">
          {faqItems.map((item) => (
            <details
              key={item.q}
              className="group rounded-md border border-rule bg-page/75 p-3.5 sm:p-4"
            >
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink">
                {item.q}
              </summary>
              <p className="tabular-nums mt-2 font-mono text-xs leading-relaxed text-muted sm:text-sm">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
