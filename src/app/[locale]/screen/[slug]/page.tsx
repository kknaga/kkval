import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { formatMessage, getMessages } from "@/lib/i18n/messages";
import {
  getScreenerResults,
  SCREENER_SLUGS,
  type ScreenerSlug,
} from "@/lib/queries/companies";
import { buildAbsoluteLocaleAlternates, buildSocialMetadata } from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import {
  ScreenerResults,
  type ScreenerRowItem,
} from "@/components/ScreenerResults";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{
    locale: string;
    slug: string;
  }>;
}

function isScreenerSlug(val: string): val is ScreenerSlug {
  return (SCREENER_SLUGS as readonly string[]).includes(val);
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  if (!isScreenerSlug(slug)) return {};

  const msg = getMessages(locale);
  const card = msg.screen.cards[slug];
  const title = `${card.title} | kkval.com`;
  const description = card.description;
  const alternates = buildAbsoluteLocaleAlternates(`/screen/${slug}`, locale);
  return {
    title,
    description,
    alternates,
    ...buildSocialMetadata({
      title,
      description,
      url: alternates.canonical,
      locale,
    }),
  };
}

export default async function ScreenerPage({ params }: PageProps) {
  const { locale: rawLocale, slug } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale || !isScreenerSlug(slug)) notFound();

  const msg = getMessages(locale);
  const card = msg.screen.cards[slug];
  const rows = await getScreenerResults(slug, 100);

  const screenerTabs = SCREENER_SLUGS.map((s) => ({
    slug: s,
    title: msg.screen.cards[s].title,
  }));

  const serializedRows: ScreenerRowItem[] = rows.map(
    ({ company, snapshot }) => ({
      cik: company.cik,
      ticker: company.ticker,
      name: company.name,
      verdict: snapshot.verdict,
      cashRunwayMonths: snapshot.cashRunwayMonths,
      isCashFlowPositive: snapshot.isCashFlowPositive,
      possibleReverseSplit: snapshot.possibleReverseSplit,
      shareDilution1yPct: snapshot.shareDilution1yPct,
      totalLiquidityUsd: snapshot.totalLiquidityUsd,
      fcfTtmUsd: snapshot.fcfTtmUsd,
    }),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <div className="font-mono text-xs font-semibold tracking-wider uppercase text-brass">
          {formatMessage(msg.screen.companiesCount, { count: rows.length })}
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {card.title}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {card.description}
        </p>
      </header>

      <AdSlot variant="leaderboard" />

      {rows.length === 0 ? (
        <p className="rounded-md border border-rule bg-surface p-8 text-center text-sm text-muted sm:p-12 sm:text-base">
          {msg.screen.empty}
        </p>
      ) : (
        <ScreenerResults
          slug={slug}
          locale={locale}
          activeTitle={card.title}
          rows={serializedRows}
          screenerTabs={screenerTabs}
          screenMsg={msg.screen}
          verdictMsg={msg.verdict}
          cashFlowPositiveLabel={msg.company.cashFlowPositive}
          monthsSuffix={msg.company.monthsSuffix}
        />
      )}
    </div>
  );
}
