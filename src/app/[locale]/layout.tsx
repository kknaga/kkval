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

      <footer className="border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom,0px)] dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-8 sm:py-10">
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-medium text-zinc-600 dark:text-zinc-300"
          >
            <Link
              href={localizePath("/screen", locale)}
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              {messages.nav.screeners}
            </Link>
            <Link
              href={localizePath("/compare", locale)}
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              {messages.nav.compare}
            </Link>
            <Link
              href={localizePath("/methodology", locale)}
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              {messages.footer.methodology}
            </Link>
            <a
              href={KKSTAKE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              kkstake.com
            </a>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              {messages.footer.privacy}
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center py-1.5 hover:text-zinc-900 hover:underline underline-offset-4 sm:min-h-0 dark:hover:text-zinc-100"
            >
              {messages.footer.terms}
            </Link>
          </nav>
          <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {messages.footer.disclaimer}
          </p>
        </div>
      </footer>
    </>
  );
}
