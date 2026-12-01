import type { Metadata } from "next";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { absoluteUrl, buildSocialMetadata } from "@/lib/seo";

const PRIVACY_TITLE = "Privacy Policy | kkval.com";
const PRIVACY_DESCRIPTION =
  "Privacy Policy for kkval.com covering browser storage, cookies, analytics, and advertising.";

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
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-sm leading-relaxed text-muted sm:px-6 [&_code]:rounded [&_code]:border [&_code]:border-rule [&_code]:bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs">
      <header className="kk-double-rule-bottom pb-4">
        <h1 className="font-display text-3xl font-bold text-ink">
          Privacy Policy
        </h1>
      </header>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-ink">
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

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-ink">
          2. Advertising &amp; Cookies
        </h2>
        <p>
          We use <strong className="text-ink">Google AdSense</strong> (and
          authorized Google advertising partners) to serve advertisements on
          kkval.com.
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
            className="font-medium text-bull underline underline-offset-4"
          >
            Google Ads Settings
          </a>{" "}
          or{" "}
          <a
            href="https://optout.aboutads.info"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-bull underline underline-offset-4"
          >
            aboutads.info
          </a>
          .
        </p>
      </section>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-ink">
          3. Contact
        </h2>
        <p>
          Questions regarding this Privacy Policy can be sent to{" "}
          <a
            href="mailto:contact@kkval.com"
            className="font-medium text-bull underline underline-offset-4"
          >
            contact@kkval.com
          </a>
          .
        </p>
      </section>
    </article>
  );
}
