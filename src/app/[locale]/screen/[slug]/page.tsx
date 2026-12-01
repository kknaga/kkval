import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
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
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:space-y-10 sm:px-8 sm:py-12">
      <header className="space-y-2 border-b border-zinc-200 pb-5 sm:pb-6 dark:border-zinc-800">
        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          {formatMessage(msg.screen.companiesCount, { count: rows.length })}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-50">
          {card.title}
        </h1>
        <p className="max-w-2xl text-sm text-zinc-500 sm:text-base dark:text-zinc-400">
          {card.description}
        </p>
      </header>

      <AdSlot variant="leaderboard" />

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 sm:p-12 sm:text-base dark:border-zinc-800 dark:bg-zinc-900/70">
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
