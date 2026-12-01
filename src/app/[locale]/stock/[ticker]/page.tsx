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
import { FinancialCharts } from "@/components/FinancialCharts";
import { HealthCheckCard } from "@/components/HealthCheckCard";
import { ProvenanceTable } from "@/components/ProvenanceTable";

export const revalidate = 3600;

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

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:space-y-10 sm:px-8 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      {/* Company Header Card */}
      <header className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-col justify-between gap-4 sm:gap-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <CompanyBadge ticker={company.ticker} size="responsive" />
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-50">
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  {company.ticker}
                </span>{" "}
                — {displayCompanyName}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500 sm:mt-3 dark:text-zinc-400">
                {company.exchange && (
                  <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium dark:border-zinc-800 dark:bg-zinc-950">
                    {company.exchange}
                  </span>
                )}
                <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium dark:border-zinc-800 dark:bg-zinc-950">
                  {currency}
                </span>
                <span className="hidden rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono sm:inline-block dark:border-zinc-800 dark:bg-zinc-950">
                  CIK {company.cik}
                </span>
                {snapshot?.summaryDataJson.latestPeriodEnd && (
                  <span className="hidden sm:inline">
                    {msg.company.latestXbrlPeriod}:{" "}
                    {snapshot.summaryDataJson.latestPeriodEnd}
                  </span>
                )}
                {company.lastFilingDate && (
                  <span className="hidden sm:inline">
                    Last SEC filing: {company.lastFilingDate}
                  </span>
                )}
              </div>

              {/* Mobile progressive disclosure for secondary filing metadata */}
              <details className="mt-2 sm:hidden">
                <summary className="inline-flex min-h-9 cursor-pointer items-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  CIK {company.cik}
                  {snapshot?.summaryDataJson.latestPeriodEnd
                    ? ` • ${snapshot.summaryDataJson.latestPeriodEnd}`
                    : ""}
                </summary>
                <div className="mt-1.5 space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {snapshot?.summaryDataJson.latestPeriodEnd && (
                    <div>
                      {msg.company.latestXbrlPeriod}:{" "}
                      {snapshot.summaryDataJson.latestPeriodEnd}
                    </div>
                  )}
                  {company.lastFilingDate && (
                    <div>Last SEC filing: {company.lastFilingDate}</div>
                  )}
                </div>
              </details>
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
            <a
              href={`${KKSTAKE_URL}/company/${company.ticker}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 sm:min-h-0 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {company.ticker} {msg.company.insidersTitle} on kkstake.com →
            </a>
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
            className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 whitespace-nowrap transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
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
        annual={annual}
        quarterly={quarterly}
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
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {msg.company.insidersTitle}
            </h2>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400">
                {openMarketInsiders.length > 0
                  ? msg.company.openMarketOnly
                  : msg.company.includeAllTx}
              </span>
              <a
                href={`${KKSTAKE_URL}/company/${company.ticker}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                kkstake.com →
              </a>
            </div>
          </div>

          {topInsiders.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-400">{msg.company.noInsiders}</p>
          ) : (
            <>
              {/* Mobile Card List (no horizontal scroll) */}
              <div className="mt-4 space-y-2.5 md:hidden">
                {mobilePrimaryInsiders.map((tx) => {
                  const isBuy = tx.transactionCode === "P";
                  const isSell = tx.transactionCode === "S";
                  const badgeLabel = isBuy
                    ? msg.company.insiderBuy
                    : isSell
                      ? msg.company.insiderSell
                      : `${msg.company.insiderOther} (${tx.transactionCode})`;
                  const badgeClass = isBuy
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : isSell
                      ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                      : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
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
                      className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {tx.ownerName}
                          </div>
                          {tx.ownerTitle && (
                            <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {tx.ownerTitle}
                            </div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                        >
                          {badgeLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-end justify-between gap-3">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="tabular-nums">
                            {tx.transactionDate || tx.filingDate}
                          </span>
                          {" • "}
                          <span className="tabular-nums">
                            {formatCompactNumber(tx.shares, locale)}{" "}
                            {msg.company.colShares}
                          </span>
                        </div>
                        <div className="tabular-nums text-right text-sm">
                          {impact ? (
                            <>
                              <div
                                className={`font-bold ${
                                  isBuy
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {impact}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                {formatCompactCurrency(
                                  tx.totalValueUsd,
                                  "USD",
                                  locale,
                                )}
                              </div>
                            </>
                          ) : (
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatCompactCurrency(
                                tx.totalValueUsd,
                                "USD",
                                locale,
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 border-t border-zinc-200/70 pt-2 dark:border-zinc-800">
                        <a
                          href={buildSecFilingUrl(
                            company.cik,
                            tx.accn,
                            tx.primaryDocument,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-emerald-700 hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-emerald-400"
                        >
                          Form 4 ↗
                        </a>
                      </div>
                    </div>
                  );
                })}

                {mobileExtraInsiders.length > 0 && (
                  <details className="pt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatMessage(msg.company.showMoreRows, {
                        count: mobileExtraInsiders.length,
                      })}
                    </summary>
                    <div className="mt-2.5 space-y-2.5">
                      {mobileExtraInsiders.map((tx) => {
                        const isBuy = tx.transactionCode === "P";
                        const isSell = tx.transactionCode === "S";
                        const badgeLabel = isBuy
                          ? msg.company.insiderBuy
                          : isSell
                            ? msg.company.insiderSell
                            : `${msg.company.insiderOther} (${tx.transactionCode})`;
                        const badgeClass = isBuy
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : isSell
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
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
                            className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                  {tx.ownerName}
                                </div>
                                {tx.ownerTitle && (
                                  <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                    {tx.ownerTitle}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                              >
                                {badgeLabel}
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-end justify-between gap-3">
                              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                <span className="tabular-nums">
                                  {tx.transactionDate || tx.filingDate}
                                </span>
                                {" • "}
                                <span className="tabular-nums">
                                  {formatCompactNumber(tx.shares, locale)}{" "}
                                  {msg.company.colShares}
                                </span>
                              </div>
                              <div className="tabular-nums text-right text-sm">
                                {impact ? (
                                  <>
                                    <div
                                      className={`font-bold ${
                                        isBuy
                                          ? "text-emerald-700 dark:text-emerald-400"
                                          : "text-rose-600 dark:text-rose-400"
                                      }`}
                                    >
                                      {impact}
                                    </div>
                                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                      {formatCompactCurrency(
                                        tx.totalValueUsd,
                                        "USD",
                                        locale,
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {formatCompactCurrency(
                                      tx.totalValueUsd,
                                      "USD",
                                      locale,
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-2.5 border-t border-zinc-200/70 pt-2 dark:border-zinc-800">
                              <a
                                href={buildSecFilingUrl(
                                  company.cik,
                                  tx.accn,
                                  tx.primaryDocument,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-10 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-emerald-700 hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-emerald-400"
                              >
                                Form 4 ↗
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}
              </div>

              {/* Desktop Table */}
              <div
                tabIndex={0}
                role="region"
                aria-label={msg.company.insidersTitle}
                className="mt-6 hidden overflow-x-auto md:block"
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      <th className="py-3 pr-3 font-medium">{msg.company.colDate}</th>
                      <th className="py-3 pr-3 font-medium">{msg.company.colInsider}</th>
                      <th className="py-3 pr-3 font-medium">{msg.company.colType}</th>
                      <th className="py-3 pr-3 text-right font-medium">{msg.company.colShares}</th>
                      <th className="py-3 pr-3 text-right font-medium">{msg.company.colValue}</th>
                      <th className="py-3 text-right font-medium">{msg.company.colFiling}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {topInsiders.map((tx) => {
                      const isBuy = tx.transactionCode === "P";
                      const isSell = tx.transactionCode === "S";
                      const badgeLabel = isBuy
                        ? msg.company.insiderBuy
                        : isSell
                          ? msg.company.insiderSell
                          : `${msg.company.insiderOther} (${tx.transactionCode})`;
                      const badgeClass = isBuy
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : isSell
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                          : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
                      const impact =
                        isBuy || isSell
                          ? formatTradeImpact({
                              action: isBuy ? "P" : "S",
                              shares: tx.shares,
                              sharesAfter: tx.sharesAfter,
                            })
                          : null;

                      return (
                        <tr key={tx.id}>
                          <td className="tabular-nums whitespace-nowrap py-3.5 pr-3 text-zinc-600 dark:text-zinc-400">
                            {tx.transactionDate || tx.filingDate}
                          </td>
                          <td className="max-w-[160px] truncate py-3.5 pr-3">
                            <div className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                              {tx.ownerName}
                            </div>
                            {tx.ownerTitle && (
                              <div className="truncate text-xs text-zinc-400">
                                {tx.ownerTitle}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3.5 pr-3">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                            >
                              {badgeLabel}
                            </span>
                          </td>
                          <td className="tabular-nums whitespace-nowrap py-3.5 pr-3 text-right">
                            {formatCompactNumber(tx.shares, locale)}
                          </td>
                          <td className="tabular-nums whitespace-nowrap py-3.5 pr-3 text-right">
                            {impact ? (
                              <>
                                <div
                                  className={`font-bold ${
                                    isBuy
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {impact}
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                  {formatCompactCurrency(tx.totalValueUsd, "USD", locale)}
                                </div>
                              </>
                            ) : (
                              formatCompactCurrency(tx.totalValueUsd, "USD", locale)
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3.5 text-right">
                            <a
                              href={buildSecFilingUrl(
                                company.cik,
                                tx.accn,
                                tx.primaryDocument,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              Form 4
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
        </section>

        <section
          id="funds"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {msg.company.fundsTitle}
          </h2>

          {topInstitutions.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-400">{msg.company.noFunds}</p>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="mt-4 space-y-2.5 md:hidden">
                {mobilePrimaryFunds.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {h.managerName}
                        {h.putCall ? ` (${h.putCall})` : ""}
                      </div>
                      <div className="tabular-nums shrink-0 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {formatCompactCurrency(h.valueUsd, "USD", locale)}
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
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
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatMessage(msg.company.showMoreRows, {
                        count: mobileExtraFunds.length,
                      })}
                    </summary>
                    <div className="mt-2.5 space-y-2.5">
                      {mobileExtraFunds.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {h.managerName}
                              {h.putCall ? ` (${h.putCall})` : ""}
                            </div>
                            <div className="tabular-nums shrink-0 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                              {formatCompactCurrency(h.valueUsd, "USD", locale)}
                            </div>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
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
                className="mt-6 hidden overflow-x-auto md:block"
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      <th className="py-3 pr-3 font-medium">{msg.company.colManager}</th>
                      <th className="py-3 pr-3 text-right font-medium">{msg.company.colShares}</th>
                      <th className="py-3 pr-3 text-right font-medium">
                        {msg.company.colPositionValue}
                      </th>
                      <th className="py-3 text-right font-medium">{msg.company.colQuarter}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {topInstitutions.map((h) => (
                      <tr key={h.id}>
                        <td className="max-w-[200px] truncate py-3.5 pr-3 font-medium text-zinc-800 dark:text-zinc-200">
                          {h.managerName}
                          {h.putCall ? ` (${h.putCall})` : ""}
                        </td>
                        <td className="tabular-nums whitespace-nowrap py-3.5 pr-3 text-right">
                          {formatCompactNumber(h.shares, locale)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap py-3.5 pr-3 text-right font-semibold">
                          {formatCompactCurrency(h.valueUsd, "USD", locale)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap py-3.5 text-right text-zinc-500 dark:text-zinc-400">
                          {h.quarterEnd}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Provenance Table */}
      <ProvenanceTable
        cik={company.cik}
        periods={annual.length > 0 ? annual : quarterly}
        currency={currency}
        locale={locale}
        msg={msg.company}
      />

      {/* Recent SEC Filings & Dilution Alerts */}
      {topFilings.length > 0 && (
        <section
          id="filings"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {msg.company.filingsTitle}
          </h2>
          <div className="mt-4 grid gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {mobilePrimaryFilings.map((f) => (
              <a
                key={f.accn}
                href={buildSecFilingUrl(company.cik, f.accn, f.primaryDocument)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-zinc-200/80 px-4 py-3 text-sm transition-colors hover:border-emerald-500 dark:border-zinc-800"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                    {f.form}
                  </span>
                  {f.isDilutionFiling && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {msg.company.dilutionBadge}
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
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
                className="hidden min-h-12 items-center justify-between gap-3 rounded-xl border border-zinc-200/80 px-4 py-3 text-sm transition-colors hover:border-emerald-500 sm:flex dark:border-zinc-800"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                    {f.form}
                  </span>
                  {f.isDilutionFiling && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {msg.company.dilutionBadge}
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                  {f.filingDate}
                </span>
              </a>
            ))}
          </div>

          {mobileExtraFilings.length > 0 && (
            <details className="mt-3 sm:hidden">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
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
                    className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-zinc-200/80 px-4 py-3 text-sm transition-colors hover:border-emerald-500 dark:border-zinc-800"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                        {f.form}
                      </span>
                      {f.isDilutionFiling && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {msg.company.dilutionBadge}
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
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
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {msg.company.peerCompareTitle}
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
            {peers.map((p) => {
              const { slug } = canonicalizeComparePair(company.ticker, p.ticker);
              return (
                <Link
                  key={p.ticker}
                  href={localizePath(`/compare/${slug}`, locale)}
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition-colors hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <span className="shrink-0 font-mono text-emerald-700 dark:text-emerald-400">
                    {company.ticker} vs {p.ticker}
                  </span>
                  <span className="truncate font-normal text-zinc-500 dark:text-zinc-400">
                    {cleanCompanyName(p.name) || p.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Collapsible Visible FAQ matching FAQPage JSON-LD */}
      <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          {msg.company.faqTitle}
        </h2>
        <div className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-3 sm:gap-4">
          {faqItems.map((item) => (
            <details
              key={item.q}
              className="group rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-3.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-950/50"
            >
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {item.q}
              </summary>
              <p className="tabular-nums mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
