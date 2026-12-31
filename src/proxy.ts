import { NextResponse, type NextRequest } from "next/server";
import { resolveConsolidatedRedirect } from "@/lib/consolidated-redirects";
import { DEFAULT_LOCALE, localizePath, normalizeLocaleSlug } from "@/lib/i18n/locales";
import {
  isMarkdownNegotiablePath,
  prefersMarkdown,
} from "@/lib/markdown/contentNegotiation";

const RESERVED_TOP_SEGMENTS = new Set([
  "stock",
  "compare",
  "calculator",
  "screen",
  "watchlist",
  "methodology",
  "privacy",
  "terms",
  "api",
  "sitemap",
  "sitemap.xml",
  "robots.txt",
  "ads.txt",
  "manifest.webmanifest",
]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const consolidatedTarget = resolveConsolidatedRedirect(pathname);
  if (consolidatedTarget) {
    return NextResponse.redirect(new URL(consolidatedTarget, request.url), 308);
  }

  const segments = pathname.split("/");
  const firstSegment = segments[1] ?? "";
  const matchedLocale = normalizeLocaleSlug(firstSegment);

  // Redirect explicit /en or /en/... to unprefixed default URL (308 permanent)
  if (matchedLocale === DEFAULT_LOCALE) {
    const rest = `/${segments.slice(2).join("/")}`;
    const targetPath = rest === "/" ? "/" : rest.replace(/\/+$/, "") || "/";
    const url = new URL(`${targetPath}${search}`, request.url);
    return NextResponse.redirect(url, 308);
  }

  // Canonicalize uppercase/underscore locale prefixes (e.g. /ZH_TW/... -> /zh-tw/...)
  if (matchedLocale && firstSegment !== matchedLocale) {
    const rest = segments.slice(2).join("/");
    const targetPath = rest ? `/${matchedLocale}/${rest}` : `/${matchedLocale}`;
    const url = new URL(`${targetPath}${search}`, request.url);
    return NextResponse.redirect(url, 308);
  }

  const routeIndex = matchedLocale ? 2 : 1;
  if (segments[routeIndex] === "valuations" && segments.length === routeIndex + 2) {
    const { findLegacyValuationTicker } = await import("@/lib/legacy-valuation");
    const ticker = await findLegacyValuationTicker(segments[routeIndex + 1]);
    if (ticker) {
      const destination = localizePath(
        `/stock/${encodeURIComponent(ticker)}`,
        matchedLocale ?? DEFAULT_LOCALE,
      );
      return NextResponse.redirect(new URL(`${destination}${search}`, request.url), 301);
    }
  }

  // Bare uppercase ticker shortcut (/AAPL -> /stock/AAPL) without colliding with lowercase locale slugs (/ko, /de, /es, /pt)
  if (
    segments.length === 2 &&
    !RESERVED_TOP_SEGMENTS.has(firstSegment.toLowerCase()) &&
    /^[A-Z]{1,5}(?:-[A-Z])?$/.test(firstSegment)
  ) {
    const url = new URL(`/stock/${firstSegment}${search}`, request.url);
    return NextResponse.redirect(url, 308);
  }

  const pathWithoutLocale = matchedLocale
    ? `/${segments.slice(2).join("/")}` || "/"
    : pathname;
  const activeLocale = matchedLocale ?? DEFAULT_LOCALE;
  const markdownEligible = isMarkdownNegotiablePath(pathWithoutLocale);

  if (
    markdownEligible &&
    (request.method === "GET" || request.method === "HEAD") &&
    prefersMarkdown(request.headers.get("accept"))
  ) {
    const mdUrl = request.nextUrl.clone();
    mdUrl.pathname = "/api/markdown";
    mdUrl.search = "";
    mdUrl.searchParams.set("path", pathWithoutLocale);
    mdUrl.searchParams.set("locale", activeLocale);
    const mdRes = NextResponse.rewrite(mdUrl);
    mdRes.headers.set("Vary", "Accept");
    return mdRes;
  }

  if (matchedLocale) {
    const res = NextResponse.next();
    if (markdownEligible) res.headers.append("Vary", "Accept");
    return res;
  }

  // Unprefixed path -> internally rewrite to /en/... without changing URL
  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname =
    pathname === "/" ? `/${DEFAULT_LOCALE}` : `/${DEFAULT_LOCALE}${pathname}`;

  const res = NextResponse.rewrite(rewriteUrl);
  if (markdownEligible) res.headers.append("Vary", "Accept");
  return res;
}

export const config = {
  matcher: [
    "/valuations/:slug",
    "/:locale(en|es|ko|pt|ja|zh-tw|de)/valuations/:slug",
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap|opengraph-image|twitter-image|.*\\..*).*)",
  ],
};
