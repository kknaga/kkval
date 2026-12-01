import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { localizePath, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { buildAbsoluteLocaleAlternates, buildSocialMetadata } from "@/lib/seo";

const POPULAR_PAIRS = [
  ["AAPL", "MSFT"],
  ["AMD", "NVDA"],
  ["IONQ", "RGTI"],
  ["LCID", "RIVN"],
  ["MARA", "RIOT"],
  ["BABA", "NIO"],
  ["AMZN", "META"],
  ["DNA", "PLUG"],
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
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {msg.home.compareHeading}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {msg.compare.tryPair}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {POPULAR_PAIRS.map(([a, b]) => {
          const [first, second] = a <= b ? [a, b] : [b, a];
          return (
            <Link
              key={`${first}-${second}`}
              href={localizePath(`/compare/${first}-vs-${second}`, locale)}
              className="block h-full"
            >
              <article className="group flex min-h-16 items-center justify-center gap-2.5 rounded-md border border-rule bg-surface p-4 text-center font-mono text-sm font-bold text-ink transition-all hover:border-bull hover:bg-bull-bg/40 hover:shadow-md sm:justify-between sm:p-6 sm:text-left sm:text-base">
                <span className="flex items-center gap-2">
                  <span className="group-hover:text-bull">{first}</span>
                  <span className="text-[11px] font-semibold tracking-widest uppercase text-brass">
                    vs
                  </span>
                  <span className="group-hover:text-bull">{second}</span>
                </span>
                <span
                  className="hidden text-xs text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-bull sm:inline"
                  aria-hidden="true"
                >
                  →
                </span>
              </article>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
