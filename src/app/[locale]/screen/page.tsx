import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { localizePath, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { SCREENER_SLUGS } from "@/lib/queries/companies";
import { runCustomScreener } from "@/lib/queries/screener";
import { parseScreenerSearchParams } from "@/lib/screener";
import { buildAbsoluteLocaleAlternates, buildSocialMetadata } from "@/lib/seo";
import { CustomScreener } from "@/components/CustomScreener";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const title = msg.meta.screenIndexTitle;
  const description = msg.meta.screenIndexDescription;
  const alternates = buildAbsoluteLocaleAlternates("/screen", locale);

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

export default async function ScreenIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale: rawLocale }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const msg = getMessages(locale);
  const initialFilters = parseScreenerSearchParams(resolvedSearchParams);
  const initialData = await runCustomScreener(initialFilters);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:space-y-12 sm:px-8 sm:py-12">
      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {msg.screen.builderTitle}
        </h1>
        <p className="max-w-2xl text-sm text-muted sm:text-base">
          {msg.screen.builderSub}
        </p>
      </header>

      <CustomScreener
        locale={locale}
        initialFilters={initialFilters}
        initialData={initialData}
        screenMsg={msg.screen}
        verdictMsg={msg.verdict}
        entityClassMsg={msg.entityClass}
        marginTrendMsg={msg.marginTrend}
        netMarginLabel={msg.compare.metricNetMargin}
        cashFlowPositiveLabel={msg.company.cashFlowPositive}
        monthsSuffix={msg.company.monthsSuffix}
      />

      <section className="space-y-5 pt-4">
        <div className="kk-double-rule-bottom space-y-1 pb-3">
          <h2 className="font-display text-2xl font-bold text-ink">
            {msg.screen.curatedDirectoryHeading}
          </h2>
          <p className="text-sm text-muted">{msg.screen.indexSub}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {SCREENER_SLUGS.map((slug, idx) => {
            const card = msg.screen.cards[slug];
            return (
              <Link
                key={slug}
                href={localizePath(`/screen/${slug}`, locale)}
                className="block h-full"
              >
                <article className="group flex h-full flex-col justify-between rounded-md border border-rule bg-surface p-5 transition-all hover:border-bull hover:shadow-md sm:p-6">
                  <div>
                    <div className="flex items-center justify-between border-b border-rule pb-2.5">
                      <span className="font-mono text-xs font-bold tracking-widest text-brass">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className="font-mono text-xs text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-bull"
                        aria-hidden="true"
                      >
                        →
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-lg font-bold text-ink group-hover:text-bull">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {card.description}
                    </p>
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
