import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GoogleTagManager } from "@next/third-parties/google";
import { PwaRegister } from "@/components/PwaRegister";
import { FeedbackTriggerButton, FeedbackWidget } from "@/components/FeedbackWidget";
import LocaleSwitchPrompt from "@/components/LocaleSwitchPrompt";
import { SiteHeader } from "@/components/SiteHeader";
import { getAdSenseClient } from "@/lib/adsense";
import {
  getOgLocale,
  localizePath,
  normalizeLocaleSlug,
  SUPPORTED_LOCALES,
} from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { getRiskFeedMessages } from "@/lib/risk-feed/messages";
import { buildAbsoluteLocaleAlternates, KKSTAKE_URL, SITE_URL } from "@/lib/seo";
import "../globals.css";

const displayFont = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display",
  display: "optional",
});

const sansFont = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "optional",
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "optional",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#0d120f" },
  ],
};

const FOUC_SCRIPT = `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const riskMessages = getRiskFeedMessages(locale);
  const alternates = buildAbsoluteLocaleAlternates("/", locale);

  return {
    metadataBase: new URL(SITE_URL),
    applicationName: "kkval.com",
    verification: {
      other: {
        "naver-site-verification": "3cbdee332ca72d6ded9e8fca4945715aa67c6e54",
      },
    },
    title: {
      default: riskMessages.meta.siteTitle,
      template: "%s",
    },
    description: riskMessages.meta.siteDescription,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { url: "/logo.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: ["/favicon.ico"],
      apple: [
        { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "kkval",
    },
    robots: {
      index: true,
      follow: true,
    },
    alternates,
    openGraph: {
      type: "website",
      siteName: "kkval.com",
      locale: getOgLocale(locale),
      alternateLocale: SUPPORTED_LOCALES.filter((l) => l.slug !== locale).map(
        (l) => getOgLocale(l.slug),
      ),
      title: riskMessages.meta.siteTitle,
      description: riskMessages.meta.siteDescription,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: riskMessages.meta.siteTitle,
      description: riskMessages.meta.siteDescription,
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
  const riskMessages = getRiskFeedMessages(locale);
  const gtmId = process.env.NEXT_PUBLIC_GTM_ID?.trim() || "GTM-MPSFVHMS";
  const adsenseClient = getAdSenseClient();

  return (
    <html
      lang={locale}
      className={`${displayFont.variable} ${sansFont.variable} ${monoFont.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        {gtmId ? (
          <link rel="preconnect" href="https://www.googletagmanager.com" />
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: FOUC_SCRIPT }} />
        {adsenseClient ? (
          <>
            <link
              rel="dns-prefetch"
              href="https://pagead2.googlesyndication.com"
            />
            <link
              rel="preconnect"
              href="https://pagead2.googlesyndication.com"
              crossOrigin="anonymous"
            />
            <meta name="google-adsense-account" content={adsenseClient} />
            <script
              id="adsbygoogle-loader"
              dangerouslySetInnerHTML={{
                __html: `(function(){var w=window;var d=document;if(w.__kvAdsInit)return;w.__kvAdsInit=true;window.addEventListener('error',function(e){var t=e&&e.target;if(t&&t.tagName==='SCRIPT'&&String(t.src||'').indexOf('adsbygoogle.js')!==-1){d.documentElement.dataset.adsenseBlocked='true';}},true);var isMobile=!!(w.matchMedia&&w.matchMedia('(max-width: 768px)').matches);var evts=['scroll','pointerdown','keydown','touchstart','mousemove'];var timer=null,onLoad=null,onDcl=null;function cleanup(){for(var i=0;i<evts.length;i++)w.removeEventListener(evts[i],schedule);if(onLoad){w.removeEventListener('load',onLoad);onLoad=null;}if(onDcl){d.removeEventListener('DOMContentLoaded',onDcl);onDcl=null;}if(timer!==null){clearTimeout(timer);timer=null;}}function load(){cleanup();w.__kvAdsDeferred=false;if(d.querySelector('script[src*="adsbygoogle.js"]'))return;d.documentElement.dataset.adsenseRequested='true';var s=d.createElement('script');s.async=true;s.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}';s.crossOrigin='anonymous';s.onload=function(){d.documentElement.dataset.adsenseLoaded='true';};s.onerror=function(){d.documentElement.dataset.adsenseBlocked='true';};d.head.appendChild(s);}function schedule(){cleanup();timer=setTimeout(load,0);}w.__kvAdsDeferred=true;for(var j=0;j<evts.length;j++)w.addEventListener(evts[j],schedule,{once:true,passive:true});if(isMobile){if(d.readyState==='complete'){timer=setTimeout(load,1200);}else{onLoad=function(){onLoad=null;timer=setTimeout(load,1200);};w.addEventListener('load',onLoad,{once:true});}}else{if(d.readyState!=='loading'){timer=setTimeout(load,300);}else{onDcl=function(){onDcl=null;timer=setTimeout(load,300);};d.addEventListener('DOMContentLoaded',onDcl,{once:true});}}})();`,
              }}
            />
          </>
        ) : null}
      </head>
      {gtmId && <GoogleTagManager gtmId={gtmId} />}
      <body className="flex min-h-screen flex-col bg-page text-ink font-sans antialiased">
        <PwaRegister />
        <SiteHeader
          locale={locale}
          nav={messages.nav}
          riskNav={riskMessages.nav}
          feedbackLabel={messages.footer.feedback}
        />

        <main className="flex-1">{children}</main>

        <footer className="kk-double-rule-top bg-surface pb-[env(safe-area-inset-bottom,0px)]">
          <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-8 sm:py-10">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
              <span className="font-display text-lg font-bold tracking-tight text-ink">
                kkval<span className="text-brass">.com</span>
              </span>

              <nav
                aria-label="Footer"
                className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-xs font-medium tracking-wider uppercase text-muted"
              >
                <Link
                  href={localizePath("/", locale)}
                  className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
                >
                  {riskMessages.nav.riskFeed}
                </Link>
                <Link
                  href={localizePath("/screen", locale)}
                  className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
                >
                  {riskMessages.nav.screener}
                </Link>
                <Link
                  href={localizePath("/compare", locale)}
                  className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
                >
                  {riskMessages.nav.compare}
                </Link>
                <Link
                  href={localizePath("/calculator", locale)}
                  className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
                >
                  {messages.nav.calculator}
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
                  Insider Archive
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
                <a
                  href="mailto:contact@kkval.com"
                  className="inline-flex min-h-11 items-center py-1.5 hover:text-ink hover:underline underline-offset-4 sm:min-h-0"
                >
                  {messages.footer.contact}
                </a>
                <FeedbackTriggerButton
                  label={messages.footer.feedback}
                  ariaLabel={messages.footer.feedback}
                  className="inline-flex min-h-11 cursor-pointer items-center py-1.5 uppercase tracking-wider hover:text-ink hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull sm:min-h-0"
                />
              </nav>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              {messages.footer.disclaimer}
            </p>
          </div>
        </footer>
        <FeedbackWidget site="kkval" locale={locale} />
        <Suspense fallback={null}>
          <LocaleSwitchPrompt locale={locale} />
        </Suspense>
      </body>
    </html>
  );
}
