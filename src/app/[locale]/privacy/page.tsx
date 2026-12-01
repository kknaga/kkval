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
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-sm leading-relaxed text-zinc-700 sm:px-6 dark:text-zinc-300">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
        Privacy Policy
      </h1>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          1. Overview &amp; Local Browser Storage
        </h2>
        <p>
          kkval.com does not require user accounts or registration. Standard web
          server access logs and third-party analytics (Google Tag Manager) may
          be used to measure traffic and maintain site reliability.
        </p>
        <p>
          Theme preference (<code>color-scheme</code>) is stored locally in your
          browser via <code>localStorage</code> and is never transmitted to our
          servers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          2. Advertising &amp; Cookies
        </h2>
        <p>
          We use <strong>Google AdSense</strong> (and authorized Google
          advertising partners) to serve advertisements on kkval.com.
        </p>
        <p>
          Third-party vendors, including Google, may use cookies or similar
          technologies to serve ads based on your prior visits to this website
          or other websites. You can manage or opt out of personalized
          advertising by visiting{" "}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100"
          >
            Google Ads Settings
          </a>{" "}
          or{" "}
          <a
            href="https://optout.aboutads.info"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100"
          >
            aboutads.info
          </a>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          3. Contact
        </h2>
        <p>
          Questions regarding this Privacy Policy can be sent to{" "}
          <a
            href="mailto:contact@kkval.com"
            className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100"
          >
            contact@kkval.com
          </a>
          .
        </p>
      </section>
    </article>
  );
}
