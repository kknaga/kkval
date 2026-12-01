import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import { headers } from "next/headers";
import { GoogleTagManager } from "@next/third-parties/google";
import { PwaRegister } from "@/components/PwaRegister";
import { getAdSenseClient } from "@/lib/adsense";
import { DEFAULT_LOCALE, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";

const displayFont = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const sansFont = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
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

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "kkval.com",
  title: {
    default: "kkval.com | Know If a Stock Can Last Before You Buy",
    template: "%s",
  },
  description:
    "Check any US stock in seconds before you buy or hold: cash runway, share dilution, free cash flow, debt vs. cash, insider buying, and major institutional holders.",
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
  openGraph: {
    type: "website",
    siteName: "kkval.com",
    locale: "en_US",
    title: "kkval.com | Know If a Stock Can Last Before You Buy",
    description:
      "Check any US stock in seconds before you buy or hold: cash runway, share dilution, free cash flow, debt vs. cash, insider buying, and major institutional holders.",
  },
  twitter: {
    card: "summary_large_image",
    title: "kkval.com | Know If a Stock Can Last Before You Buy",
    description:
      "Check any US stock in seconds before you buy or hold: cash runway, share dilution, free cash flow, debt vs. cash, insider buying, and major institutional holders.",
  },
};

const FOUC_SCRIPT = `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerList = await headers();
  const locale =
    normalizeLocaleSlug(headerList.get("x-kkval-locale")) ?? DEFAULT_LOCALE;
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
        <script dangerouslySetInnerHTML={{ __html: FOUC_SCRIPT }} />
        {adsenseClient ? (
          <>
            <meta name="google-adsense-account" content={adsenseClient} />
            <script
              async
              src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
              crossOrigin="anonymous"
            />
          </>
        ) : null}
      </head>
      {gtmId && <GoogleTagManager gtmId={gtmId} />}
      <body className="flex min-h-screen flex-col bg-page text-ink font-sans antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
