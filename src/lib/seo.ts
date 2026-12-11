import {
  DEFAULT_LOCALE,
  getOgLocale,
  localizePath,
  SUPPORTED_LOCALES,
} from "@/lib/i18n/locales";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://kkval.com";

export const KKSTAKE_URL =
  process.env.NEXT_PUBLIC_KKSTAKE_URL?.replace(/\/+$/, "") ||
  "https://insiderarchive.com";

export const COMPANIES_PER_SITEMAP = 2_500;

export function absoluteUrl(pathname: string): string {
  const safePath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${SITE_URL}${safePath}`;
}

export function buildAbsoluteLocaleAlternates(
  pathname: string,
  activeLocale: string = DEFAULT_LOCALE,
): { canonical: string; languages: Record<string, string> } {
  const languages: Record<string, string> = {
    "x-default": absoluteUrl(localizePath(pathname, DEFAULT_LOCALE)),
  };
  for (const loc of SUPPORTED_LOCALES) {
    languages[loc.hreflang] = absoluteUrl(localizePath(pathname, loc.slug));
  }
  return {
    canonical: absoluteUrl(localizePath(pathname, activeLocale)),
    languages,
  };
}

export const MAX_COMPARE_TICKERS = 4;
const COMPARE_TICKER_RE = /^[A-Za-z0-9.-]{1,8}$/;

export function canonicalizeComparePair(
  tickerA: string,
  tickerB: string,
): { a: string; b: string; slug: string } {
  const cleanA = tickerA.trim().toUpperCase();
  const cleanB = tickerB.trim().toUpperCase();
  if (cleanA <= cleanB) {
    return { a: cleanA, b: cleanB, slug: `${cleanA}-vs-${cleanB}` };
  }
  return { a: cleanB, b: cleanA, slug: `${cleanB}-vs-${cleanA}` };
}

export function canonicalizeCompareTickers(
  rawTickers: string[],
): { tickers: string[]; slug: string } | null {
  const cleaned: string[] = [];
  for (const raw of rawTickers) {
    const clean = raw.trim().toUpperCase();
    if (!clean) continue;
    if (!COMPARE_TICKER_RE.test(clean)) return null;
    cleaned.push(clean);
  }
  const unique = Array.from(new Set(cleaned));
  if (unique.length < 2 || unique.length > MAX_COMPARE_TICKERS) {
    return null;
  }
  unique.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    tickers: unique,
    slug: unique.join("-vs-"),
  };
}

export function parseCompareSlug(
  pairSlug: string,
): { rawA: string; rawB: string } | null {
  const match = /^([A-Za-z0-9.-]{1,8})-vs-([A-Za-z0-9.-]{1,8})$/i.exec(
    pairSlug.trim(),
  );
  if (!match) return null;
  const rawA = match[1].toUpperCase();
  const rawB = match[2].toUpperCase();
  if (rawA === rawB) return null;
  return { rawA, rawB };
}

export function parseCompareTickers(pairSlug: string): string[] | null {
  const trimmed = pairSlug.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(/-vs-/i);
  if (parts.length < 2 || parts.length > MAX_COMPARE_TICKERS) return null;
  const upper: string[] = [];
  for (const part of parts) {
    if (!COMPARE_TICKER_RE.test(part)) return null;
    upper.push(part.toUpperCase());
  }
  if (new Set(upper).size !== upper.length) return null;
  return upper;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildSocialMetadata({
  title,
  description,
  url,
  locale,
  type = "website",
}: {
  title: string;
  description: string;
  url: string;
  locale: string;
  type?: "website" | "article";
}) {
  return {
    openGraph: {
      type,
      siteName: "kkval.com",
      locale: getOgLocale(locale),
      url,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
    },
  };
}
