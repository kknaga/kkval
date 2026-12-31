import { Suspense } from "react";
import { notFound } from "next/navigation";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getRiskFeedMessages } from "@/lib/risk-feed/messages";
import { parseRiskFeedParams } from "@/lib/risk-feed/spec";
import { queryRiskFeed } from "@/lib/queries/risk-feed";
import { absoluteUrl, serializeJsonLd } from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { RouteTransitionNotice } from "@/components/RouteTransitionNotice";
import { RiskFeedClient } from "@/components/risk-feed/RiskFeedClient";

export const dynamic = "force-dynamic";

interface HomePageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ params, searchParams }: HomePageProps) {
  const [{ locale: rawLocale }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const messages = getRiskFeedMessages(locale);
  const initialParams = parseRiskFeedParams(resolvedSearch);
  const initialData = await queryRiskFeed(initialParams);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "kkval.com",
    url: absoluteUrl("/"),
    description: messages.meta.siteDescription,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <Suspense fallback={null}>
        <RouteTransitionNotice
          title={messages.transition.screenConsolidatedTitle}
          body={messages.transition.screenConsolidatedBody}
          dismissLabel={messages.transition.dismiss}
        />
      </Suspense>

      <header className="space-y-2">
        <h1 className="font-display text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-4xl">
          {messages.home.heading}
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-muted)]">
          {messages.home.subtitle}
        </p>
      </header>

      <RiskFeedClient
        locale={locale}
        messages={messages}
        initialParams={initialParams}
        initialData={initialData}
      />

      <div className="pt-4">
        <AdSlot variant="leaderboard" slotPosition="bottom" />
      </div>
    </div>
  );
}
