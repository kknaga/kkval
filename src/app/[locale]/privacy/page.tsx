import type { Metadata } from "next";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { absoluteUrl, buildSocialMetadata } from "@/lib/seo";

const PRIVACY_TITLE = "Privacy Policy | kkval.com";
const PRIVACY_DESCRIPTION =
  "Privacy Policy for kkval.com covering SEC EDGAR financial data, cookies, analytics, and advertising.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const url = absoluteUrl("/privacy");

  return {
    title: PRIVACY_TITLE,
    description: PRIVACY_DESCRIPTION,
    alternates: { canonical: url },
    robots: locale === "en" ? undefined : { index: false, follow: true },
    ...buildSocialMetadata({
      title: PRIVACY_TITLE,
      description: PRIVACY_DESCRIPTION,
      url,
      locale,
    }),
  };
}

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-4 py-10 text-sm leading-relaxed text-zinc-700 sm:px-6 dark:text-zinc-300">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
        Privacy Policy
      </h1>
      <p>
        kkval.com does not require user accounts or registration. Standard web
        server access logs and third-party analytics or advertising cookies
        (such as Google Tag Manager and Google AdSense) may be used to measure
        traffic and display ads.
      </p>
      <p>
        Theme preference (<code>color-scheme</code>) is stored locally in your
        browser via <code>localStorage</code> and is never transmitted to our
        servers.
      </p>
    </article>
  );
}
