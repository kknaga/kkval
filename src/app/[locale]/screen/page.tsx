import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { getRiskFeedMessages } from "@/lib/risk-feed/messages";
import { runCustomScreener } from "@/lib/queries/screener";
import { parseScreenerSearchParams } from "@/lib/screener";
import { buildAbsoluteLocaleAlternates, buildSocialMetadata } from "@/lib/seo";
import { CustomScreener } from "@/components/CustomScreener";
import { RouteTransitionNotice } from "@/components/RouteTransitionNotice";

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
  const riskMsg = getRiskFeedMessages(locale);
  const initialFilters = parseScreenerSearchParams(resolvedSearchParams);
  const initialData = await runCustomScreener(initialFilters);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-10">
      <Suspense fallback={null}>
        <RouteTransitionNotice
          title={riskMsg.transition.screenConsolidatedTitle}
          body={riskMsg.transition.screenConsolidatedBody}
          dismissLabel={riskMsg.transition.dismiss}
        />
      </Suspense>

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
    </div>
  );
}
