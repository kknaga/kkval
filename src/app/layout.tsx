import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import { headers } from "next/headers";
import { GoogleTagManager } from "@next/third-parties/google";
import { PwaRegister } from "@/components/PwaRegister";
import { getAdSenseClient } from "@/lib/adsense";
import { DEFAULT_LOCALE, normalizeLocaleSlug } from "@/lib/i18n/locales";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";

const brandFont = Space_Grotesk({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-brand",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "kkval.com",
  title: {
    default: "kkval.com | SEC Company Health Check, Cash Runway & Dilution",
    template: "%s",
  },
  description:
    "Free SEC EDGAR health checks for US-listed stocks: cash runway, share dilution, free cash flow, Form 4 insider trades, and 13F institutional holders.",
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
    title: "kkval.com | SEC Company Health Check, Cash Runway & Dilution",
    description:
      "Free SEC EDGAR health checks for US-listed stocks: cash runway, share dilution, free cash flow, Form 4 insider trades, and 13F institutional holders.",
  },
  twitter: {
    card: "summary_large_image",
    title: "kkval.com | SEC Company Health Check, Cash Runway & Dilution",
    description:
      "Free SEC EDGAR health checks for US-listed stocks: cash runway, share dilution, free cash flow, Form 4 insider trades, and 13F institutional holders.",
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
      className={brandFont.variable}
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
      <body className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
