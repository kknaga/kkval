import type { Metadata } from "next";
import { getLocaleMeta } from "@/lib/i18n/locales";
import { buildAbsoluteLocaleAlternates } from "@/lib/seo";
import { getRiskFeedMessages } from "@/lib/risk-feed/messages";
import { WatchlistClient } from "@/components/WatchlistClient";

interface WatchlistPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: WatchlistPageProps): Promise<Metadata> {
  const { locale } = await params;
  const meta = getLocaleMeta(locale);
  const messages = getRiskFeedMessages(meta.slug);

  return {
    title: messages.meta.watchlistTitle,
    description: messages.meta.watchlistDescription,
    alternates: buildAbsoluteLocaleAlternates("/watchlist", meta.slug),
    robots: {
      index: false,
      follow: true,
    },
  };
}

export default async function WatchlistPage({ params }: WatchlistPageProps) {
  const { locale } = await params;
  const meta = getLocaleMeta(locale);
  const messages = getRiskFeedMessages(meta.slug);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 space-y-2">
        <h1 className="font-display text-3xl font-normal tracking-tight text-[var(--text-primary)]">
          {messages.watchlist.heading}
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-muted)]">
          {messages.watchlist.subtitle}
        </p>
      </header>

      <WatchlistClient locale={meta.slug} messages={messages} />
    </div>
  );
}
