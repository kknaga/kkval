import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getOgLocale,
  localizePath,
  normalizeLocaleSlug,
  SUPPORTED_LOCALES,
} from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { SCREENER_SLUGS } from "@/lib/queries/companies";
import { buildAbsoluteLocaleAlternates, KKSTAKE_URL } from "@/lib/seo";
import { SiteHeader } from "@/components/SiteHeader";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const messages = getMessages(locale);
  const alternates = buildAbsoluteLocaleAlternates("/", locale);

  return {
    title: messages.meta.siteTitle,
    description: messages.meta.siteDescription,
    alternates,
    openGraph: {
      type: "website",
      siteName: "kkval.com",
      locale: getOgLocale(locale),
      alternateLocale: SUPPORTED_LOCALES.filter((l) => l.slug !== locale).map(
        (l) => getOgLocale(l.slug),
      ),
      title: messages.meta.siteTitle,
      description: messages.meta.siteDescription,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: messages.meta.siteTitle,
      description: messages.meta.siteDescription,
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) {
    notFound();
  }

  const messages = getMessages(locale);
  const screenerLinks = SCREENER_SLUGS.map((slug) => ({
    slug,
    title: messages.screen.cards[slug].title,
  }));

  return (
    <>
      <SiteHeader
        locale={locale}
        nav={messages.nav}
        screenerLinks={screenerLinks}
      />

      <main className="flex-1">{children}</main>

      <footer className="kk-double-rule-top bg-surface pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                kkval<span className="text-brass">.com</span>
              </span>
              <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-muted">
                {messages.nav.subtitle}
              </span>
            </div>

            <nav
              aria-label="Footer"
              className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-xs font-medium tracking-wider uppercase text-muted"
            >
              <Link
                href={localizePath("/screen", locale)}
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                {messages.nav.screeners}
              </Link>
              <Link
                href={localizePath("/compare", locale)}
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                {messages.nav.compare}
              </Link>
              <Link
                href={localizePath("/methodology", locale)}
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                {messages.footer.methodology}
              </Link>
              <a
                href={KKSTAKE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                kkstake.com
              </a>
              <Link
                href="/privacy"
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                {messages.footer.privacy}
              </Link>
              <Link
                href="/terms"
                className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
              >
                {messages.footer.terms}
              </Link>
            </nav>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            {messages.footer.disclaimer}
          </p>
        </div>
      </footer>
    </>
  );
}
