import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { localizePath, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import {
  buildAbsoluteLocaleAlternates,
  buildSocialMetadata,
  canonicalizeCompareTickers,
} from "@/lib/seo";
import { CompareBuilder } from "@/components/CompareBuilder";

const POPULAR_MATCHUPS: Array<{ tickers: string[]; category: string }> = [
  { tickers: ["AAPL", "MSFT"], category: "Big Tech" },
  { tickers: ["AMD", "NVDA"], category: "AI & Chips" },
  { tickers: ["IONQ", "RGTI"], category: "Quantum" },
  { tickers: ["LCID", "RIVN"], category: "EV Makers" },
  { tickers: ["MARA", "RIOT"], category: "Crypto Miners" },
  { tickers: ["BABA", "NIO"], category: "China ADRs" },
  { tickers: ["AMZN", "META"], category: "Mega Cap" },
  { tickers: ["LLY", "NVO"], category: "GLP-1 / Pharma" },
  { tickers: ["DNA", "PLUG"], category: "Runway Watch" },
  { tickers: ["AAPL", "GOOGL", "MSFT"], category: "3-Way Cloud & Tech" },
  { tickers: ["AMD", "INTC", "NVDA"], category: "3-Way Semis" },
  { tickers: ["IONQ", "QBTS", "RGTI"], category: "3-Way Quantum" },
];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const title = `${msg.nav.compare} | kkval.com`;
  const description = msg.compare.tryPair;
  const alternates = buildAbsoluteLocaleAlternates("/compare", locale);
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

export default async function CompareIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();
  const msg = getMessages(locale);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {msg.home.compareHeading}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {msg.compare.tryPair}
        </p>
      </header>

      <CompareBuilder
        variant="hero"
        locale={locale}
        compareMsg={msg.compare}
      />

      <section className="space-y-4">
        <div className="kk-double-rule-bottom pb-2.5">
          <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
            {msg.compare.popularHeading}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {POPULAR_MATCHUPS.map((item) => {
            const canonical = canonicalizeCompareTickers(item.tickers);
            if (!canonical) return null;
            return (
              <Link
                key={canonical.slug}
                href={localizePath(`/compare/${canonical.slug}`, locale)}
                className="block h-full"
              >
                <article className="group flex h-full flex-col justify-between gap-2 rounded-md border border-rule bg-surface p-4 transition-all hover:border-bull hover:bg-bull-bg/40 hover:shadow-md sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-rule bg-page px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase text-brass">
                      {item.category}
                    </span>
                    <span
                      className="font-mono text-xs text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-bull"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-sm font-bold text-ink sm:text-base">
                    {canonical.tickers.map((ticker, idx) => (
                      <span key={ticker} className="inline-flex items-center gap-2">
                        {idx > 0 && (
                          <span className="text-[11px] font-semibold tracking-widest uppercase text-brass">
                            vs
                          </span>
                        )}
                        <span className="group-hover:text-bull">{ticker}</span>
                      </span>
                    ))}
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
