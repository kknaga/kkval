import type { Metadata } from "next";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { absoluteUrl, buildSocialMetadata } from "@/lib/seo";

const TERMS_TITLE = "Terms of Service | kkval.com";
const TERMS_DESCRIPTION =
  "Terms of Service and informational disclaimer for kkval.com.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const url = absoluteUrl("/terms");

  return {
    title: TERMS_TITLE,
    description: TERMS_DESCRIPTION,
    alternates: { canonical: url },
    robots: locale === "en" ? undefined : { index: false, follow: true },
    ...buildSocialMetadata({
      title: TERMS_TITLE,
      description: TERMS_DESCRIPTION,
      url,
      locale,
    }),
  };
}

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-10 text-sm leading-relaxed text-muted sm:px-6">
      <header className="kk-double-rule-bottom pb-4">
        <h1 className="font-display text-3xl font-bold text-ink">
          Terms of Service
        </h1>
      </header>
      <div className="space-y-4 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <p>
          All figures, ratios, and estimates presented on kkval.com are
          provided strictly for informational and educational purposes.
        </p>
        <p>
          Nothing on kkval.com constitutes investment, tax, or legal advice.
          Derived metrics may reflect reporting lags or accounting variations;
          always perform your own due diligence before making financial
          decisions.
        </p>
      </div>
    </article>
  );
}
