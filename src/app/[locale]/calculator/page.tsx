import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/AdSlot";
import { ValuationCalculator } from "@/components/ValuationCalculator";
import { localizePath, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { getFullCompanyProfile } from "@/lib/queries/companies";
import { isValidTickerShape } from "@/lib/sec/ticker-directory";
import {
  absoluteUrl,
  buildAbsoluteLocaleAlternates,
  buildSocialMetadata,
  serializeJsonLd,
} from "@/lib/seo";
import {
  buildCalculatorPresetFromProfile,
  type CalculatorCompanyPreset,
} from "@/lib/valuation/dcf";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const title = msg.meta.calculatorTitle;
  const description = msg.meta.calculatorDescription;
  const alternates = buildAbsoluteLocaleAlternates("/calculator", locale);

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

export default async function CalculatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ticker?: string }>;
}) {
  const [{ locale: rawLocale }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const msg = getMessages(locale);
  const rawTicker = typeof query.ticker === "string" ? query.ticker.trim() : "";
  const cleanTicker = rawTicker.toUpperCase();

  let initialPreset: CalculatorCompanyPreset | null = null;
  let initialErrorTicker: string | null = null;

  if (cleanTicker) {
    if (isValidTickerShape(cleanTicker)) {
      const profile = await getFullCompanyProfile(cleanTicker, {
        allowOnDemand: true,
      });
      if (profile) {
        initialPreset = buildCalculatorPresetFromProfile(profile);
      } else {
        initialErrorTicker = cleanTicker;
      }
    } else {
      initialErrorTicker = cleanTicker;
    }
  }

  const faqItems = [
    { q: msg.calculator.faqQ1, a: msg.calculator.faqA1 },
    { q: msg.calculator.faqQ2, a: msg.calculator.faqA2 },
    { q: msg.calculator.faqQ3, a: msg.calculator.faqA3 },
  ];

  const pageUrl = absoluteUrl(localizePath("/calculator", locale));
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: msg.calculator.heading,
      description: msg.meta.calculatorDescription,
      url: pageUrl,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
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
          name: msg.nav.calculator,
          item: pageUrl,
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

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <header className="kk-double-rule-bottom space-y-2 pb-5 sm:pb-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-brass">
          {msg.calculator.eyebrow}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {msg.calculator.heading}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          {msg.calculator.subheading}
        </p>
      </header>

      <ValuationCalculator
        locale={locale}
        initialPreset={initialPreset}
        initialErrorTicker={initialErrorTicker}
        msg={{
          calculator: msg.calculator,
          company: msg.company,
          verdict: msg.verdict,
          entityClass: msg.entityClass,
          warnings: msg.warnings,
          compare: msg.compare,
        }}
      />

      <AdSlot variant="leaderboard" slotPosition="mid" />

      {/* Collapsible Visible FAQ matching FAQPage JSON-LD */}
      <section className="rounded-md border border-rule bg-surface p-4 shadow-xs sm:p-7">
        <div className="kk-double-rule-bottom pb-2.5">
          <h2 className="font-display text-xl font-bold text-ink">
            {msg.calculator.faqTitle}
          </h2>
        </div>
        <div className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-3 sm:gap-4">
          {faqItems.map((item) => (
            <details
              key={item.q}
              className="group rounded-md border border-rule bg-page/75 p-3.5 sm:p-4"
            >
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink">
                {item.q}
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
