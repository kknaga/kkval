import {
  DEFAULT_LOCALE,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";

const SCREENER_REDIRECT_QUERIES: Record<
  string,
  { basePath: string; query: Record<string, string> }
> = {
  "small-caps-under-12-months-cash": {
    basePath: "/",
    query: { preset: "critical_runway", notice: "screen-consolidated" },
  },
  "highest-share-dilution-small-caps": {
    basePath: "/",
    query: { preset: "heavy_dilution", notice: "screen-consolidated" },
  },
  "cash-rich-debt-free-small-caps": {
    basePath: "/",
    query: { preset: "net_cash", notice: "screen-consolidated" },
  },
  "positive-free-cash-flow-small-caps": {
    basePath: "/",
    query: { preset: "net_cash", notice: "screen-consolidated" },
  },
  "foreign-adrs-financial-health": {
    basePath: "/",
    query: {
      preset: "dilution_filings",
      entity: "foreign",
      notice: "screen-consolidated",
    },
  },
  "recent-insider-buying-small-caps": {
    basePath: "/screen",
    query: { notice: "screen-consolidated" },
  },
};

export function getScreenerRedirectTarget(
  slug: string,
  locale: string,
): string | null {
  const mapping = SCREENER_REDIRECT_QUERIES[slug];
  if (!mapping) return null;

  const normalizedLocale = normalizeLocaleSlug(locale) ?? DEFAULT_LOCALE;
  const localizedBase = localizePath(mapping.basePath, normalizedLocale);
  const sp = new URLSearchParams(mapping.query);
  return `${localizedBase}?${sp.toString()}`;
}

export function resolveConsolidatedRedirect(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const segments = clean.split("/").filter(Boolean);
  if (segments.length < 2) return null;

  const first = segments[0];
  const matchedLocale = normalizeLocaleSlug(first);

  if (matchedLocale) {
    if (segments.length === 3 && segments[1] === "screen") {
      return getScreenerRedirectTarget(segments[2], matchedLocale);
    }
    return null;
  }

  if (segments.length === 2 && segments[0] === "screen") {
    return getScreenerRedirectTarget(segments[1], DEFAULT_LOCALE);
  }

  return null;
}
