import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatPercent,
  getOgLocale,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
import { formatMessage, getMessages } from "@/lib/i18n/messages";
import { getFullCompanyProfile } from "@/lib/queries/companies";
import { getRiskFeedMessages } from "@/lib/risk-feed/messages";
import { buildSecFilingUrl } from "@/lib/sec/client";
import {
  absoluteUrl,
  buildAbsoluteLocaleAlternates,
  KKSTAKE_URL,
  serializeJsonLd,
} from "@/lib/seo";
import { buildCalculatorPresetFromProfile } from "@/lib/valuation/dcf";
import { AdSlot } from "@/components/AdSlot";
import { CompanyBadge } from "@/components/CompanyBadge";
import { ComparePicker } from "@/components/ComparePicker";
import { FinancialCharts, type FinancialChartPeriod } from "@/components/FinancialCharts";
import { HealthCheckCard } from "@/components/HealthCheckCard";
import { ProvenanceTable } from "@/components/ProvenanceTable";
import { RecordStockVisit } from "@/components/RecordStockVisit";
import { SectionTabs } from "@/components/SectionTabs";
import { ValuationCalculator } from "@/components/ValuationCalculator";
import { WatchButton } from "@/components/WatchButton";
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
      ? `${metricSnippets.join(" | ")}. ${baseDesc}`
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
  const riskMsg = getRiskFeedMessages(locale);
  const profile = await getFullCompanyProfile(rawTicker, {
    allowOnDemand: true,
  });
  if (!profile) {
    notFound();
  }

  const { company, snapshot, annual, quarterly, filings } = profile;

  if (rawTicker !== company.ticker) {
    permanentRedirect(localizePath(`/stock/${company.ticker}`, locale));
  }

  const currency = company.reportingCurrency || "USD";
  const displayCompanyName = cleanCompanyName(company.name) || company.name;
  const topFilings = filings.slice(0, 18);
  const calculatorPreset = buildCalculatorPresetFromProfile(profile);
  const periods = annual.length > 0 ? annual : quarterly;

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
  ];

  const dilutionTabContent = (
    <div className="space-y-6">
      {snapshot && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-medium text-[var(--text-primary)]">
            {riskMsg.dossier.dilutionSectionTitle}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                {msg.company.shareDilution1y}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {snapshot.possibleReverseSplit
                  ? msg.company.reverseSplitFlag
                  : formatPercent(snapshot.shareDilution1yPct)}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                {msg.company.shareDilution3y}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {snapshot.possibleReverseSplit
                  ? msg.company.reverseSplitFlag
                  : formatPercent(snapshot.shareDilution3yPct)}
              </div>
            </div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
              <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                {msg.company.offeringFilings12m}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {snapshot.offeringFilings12m}
              </div>
            </div>
          </div>
          {snapshot.warningsJson.filter((w) =>
            w.code === "heavy_dilution" ||
            w.code === "moderate_dilution" ||
            w.code === "possible_reverse_split" ||
            w.code === "offering_filings_active",
          ).length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              {riskMsg.dossier.noDilutionFlags}
            </p>
          )}
        </div>
      )}

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-medium text-[var(--text-primary)]">
          {riskMsg.dossier.filingsSectionTitle}
        </h2>
        {topFilings.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            {riskMsg.dossier.noRecentFilings}
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {topFilings.map((f) => (
              <a
                key={f.accn}
                href={buildSecFilingUrl(company.cik, f.accn, f.primaryDocument)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 px-4 py-3 text-sm transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {f.form}
                  </span>
                  {f.isDilutionFiling && (
                    <span className="rounded border border-[var(--accent-warn)]/40 bg-[var(--accent-warn)]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-warn)]">
                      {msg.company.dilutionBadge}
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 font-mono text-xs text-[var(--text-muted)]">
                  {f.filingDate}
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const financialsTabContent =
    periods.length === 0 ? (
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]">
        {riskMsg.dossier.financialsUnavailable}
      </div>
    ) : (
      <ProvenanceTable
        cik={company.cik}
        periods={periods}
        currency={currency}
        locale={locale}
        msg={msg.company}
      />
    );

  const valuationTabContent = (
    <ValuationCalculator
      locale={locale}
      initialPreset={calculatorPreset}
      msg={{
        calculator: msg.calculator,
        company: msg.company,
        verdict: msg.verdict,
        entityClass: msg.entityClass,
        warnings: msg.warnings,
        compare: msg.compare,
      }}
    />
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-10">
      <RecordStockVisit ticker={company.ticker} name={displayCompanyName} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      {/* Section 1: Header & Risk Verdict */}
      <header className="kk-double-rule-top rounded-md border-x border-b border-rule bg-surface p-5 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-4 sm:gap-5">
            <CompanyBadge ticker={company.ticker} size="responsive" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-4xl">
                  <span className="font-mono text-bull">{company.ticker}</span>{" "}
                  <span className="text-muted font-normal">|</span>{" "}
                  {displayCompanyName}
                </h1>
              </div>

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
                  <span>
                    {msg.company.latestXbrlPeriod}:{" "}
                    {snapshot.summaryDataJson.latestPeriodEnd}
                  </span>
                )}
                {company.lastFilingDate && (
                  <span>
                    {msg.company.latestReportLabel}: {company.lastFilingDate}
                  </span>
                )}
              </div>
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
              <WatchButton
                ticker={company.ticker}
                watchLabel={riskMsg.actions.watch}
                watchingLabel={riskMsg.actions.watching}
              />
              <a
                href={`${KKSTAKE_URL}/company/${company.ticker}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <span>{riskMsg.actions.crossLinkTrades}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </header>

      {snapshot && (
        <HealthCheckCard
          company={company}
          snapshot={snapshot}
          locale={locale}
        />
      )}

      <AdSlot variant="leaderboard" slotPosition="mid" />

      {/* Section 2: Financial Charts */}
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

      <AdSlot variant="in-article" slotPosition="bottom" />

      {/* Section 3: Tabbed Reference Dossier */}
      <SectionTabs
        ariaLabel={riskMsg.dossier.tabsLabel}
        defaultId="dilution"
        items={[
          {
            id: "dilution",
            label: riskMsg.dossier.tabDilutionFilings,
            content: dilutionTabContent,
          },
          {
            id: "financials",
            label: riskMsg.dossier.tabAuditedFinancials,
            content: financialsTabContent,
          },
          {
            id: "valuation",
            label: riskMsg.dossier.tabDcfValuation,
            content: valuationTabContent,
          },
        ]}
      />
    </div>
  );
}
