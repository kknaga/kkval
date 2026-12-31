import { NextResponse, type NextRequest } from "next/server";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatPercent,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
import { estimateMarkdownTokens } from "@/lib/markdown/contentNegotiation";
import {
  getCompanyWithSnapshot,
  getFullCompanyProfile,
} from "@/lib/queries/companies";
import { queryRiskFeed } from "@/lib/queries/risk-feed";
import { parseRiskFeedParams } from "@/lib/risk-feed/spec";
import {
  absoluteUrl,
  canonicalizeCompareTickers,
  parseCompareTickers,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

function markdownResponse(
  body: string,
  opts: { status?: number; cacheControl?: string } = {},
): NextResponse {
  const status = opts.status ?? 200;
  const cacheControl =
    opts.cacheControl ?? "public, s-maxage=3600, stale-while-revalidate=86400";
  return new NextResponse(body, {
    status,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Markdown-Tokens": String(estimateMarkdownTokens(body)),
      "Cache-Control": cacheControl,
      "X-Robots-Tag": "index, follow",
    },
  });
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function GET(request: NextRequest) {
  const rawPath = request.nextUrl.searchParams.get("path") ?? "/";
  const cleanPath =
    (rawPath.startsWith("/") ? rawPath : `/${rawPath}`).replace(/\/+$/, "") ||
    "/";
  const locale =
    normalizeLocaleSlug(request.nextUrl.searchParams.get("locale")) ?? "en";

  try {
    if (cleanPath === "/") {
      const feed = await queryRiskFeed(parseRiskFeedParams({ limit: "20" }));
      const lines = [
        "# kkval.com — Pre-Trade Risk and Dilution Feed",
        "",
        `Canonical URL: ${absoluteUrl(localizePath("/", locale))}`,
        "",
        "Live feed of equity dilution filings, cash runway, share count changes, and net cash across U.S. public companies.",
        "",
        "## Latest Risk & Dilution Signals",
        "",
        "| Filed | Ticker | Company | Form | Verdict | Runway | 1Y Dilution | Liquidity |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
      ];
      for (const row of feed.rows.slice(0, 20)) {
        const name = cleanCompanyName(row.name) || row.name;
        const runway = row.isCashFlowPositive
          ? "CF+"
          : row.cashRunwayMonths != null
            ? `${row.cashRunwayMonths.toFixed(1)} mo`
            : "--";
        const dil = row.possibleReverseSplit
          ? "Rev Split"
          : formatPercent(row.shareDilution1yPct);
        const liq = formatCompactCurrency(row.totalLiquidityUsd, "USD", locale);
        lines.push(
          `| ${row.filedDate ?? "--"} | [${row.ticker}](${absoluteUrl(localizePath(`/stock/${row.ticker}`, locale))}) | ${name} | ${row.form ?? "-"} | ${row.verdict ?? "--"} | ${runway} | ${dil} | ${liq} |`,
        );
      }
      lines.push("", "---", "Source: kkval.com (public company financial filings).");
      return markdownResponse(lines.join("\n"), {
        cacheControl: "public, s-maxage=300, stale-while-revalidate=900",
      });
    }

    const stockMatch = /^\/stock\/([^/]+)$/.exec(cleanPath);
    if (stockMatch) {
      const ticker = safeDecode(stockMatch[1]).toUpperCase();
      const profile = await getFullCompanyProfile(ticker, {
        allowOnDemand: true,
      });
      if (!profile) {
        return markdownResponse(
          `# 404 Not Found\n\nTicker \`${ticker}\` was not found.`,
          {
            status: 404,
            cacheControl: "public, max-age=300",
          },
        );
      }

      const { company, snapshot, filings } = profile;
      const currency = company.reportingCurrency || "USD";
      const displayName = cleanCompanyName(company.name) || company.name;
      const lines = [
        `# ${company.ticker} — ${displayName} Financial Health & Dilution`,
        "",
        `Canonical URL: ${absoluteUrl(localizePath(`/stock/${company.ticker}`, locale))}`,
        "",
        "## Health Snapshot",
        "",
        `- **Ticker:** ${company.ticker}${company.exchange ? ` (${company.exchange})` : ""}`,
        `- **Entity Class:** ${company.entityClass}`,
        `- **Reporting Currency:** ${currency}`,
      ];
      if (snapshot) {
        lines.push(`- **Verdict:** ${snapshot.verdict}`);
        lines.push(
          `- **Cash Runway:** ${
            snapshot.isCashFlowPositive
              ? "Cash Flow Positive"
              : snapshot.cashRunwayMonths != null
                ? `${snapshot.cashRunwayMonths.toFixed(1)} months`
                : "--"
          }`,
        );
        lines.push(
          `- **Total Liquidity:** ${formatCompactCurrency(snapshot.totalLiquidityNative ?? snapshot.totalLiquidityUsd, currency, locale)}`,
        );
        lines.push(
          `- **1Y Share Dilution:** ${snapshot.possibleReverseSplit ? "Possible Reverse Split" : formatPercent(snapshot.shareDilution1yPct)}`,
        );
        lines.push(
          `- **3Y Share Dilution:** ${snapshot.possibleReverseSplit ? "Possible Reverse Split" : formatPercent(snapshot.shareDilution3yPct)}`,
        );
        lines.push(
          `- **TTM Free Cash Flow:** ${formatCompactCurrency(snapshot.fcfTtmNative ?? snapshot.fcfTtmUsd, currency, locale)}`,
        );
        if (snapshot.debtToCashRatio != null) {
          lines.push(`- **Debt / Cash Ratio:** ${snapshot.debtToCashRatio.toFixed(2)}x`);
        }
        lines.push(`- **Offering Filings (12m):** ${snapshot.offeringFilings12m}`);
        if (snapshot.summaryDataJson.latestPeriodEnd) {
          lines.push(`- **Latest Period End:** ${snapshot.summaryDataJson.latestPeriodEnd}`);
        }
      }

      if (filings.length > 0) {
        lines.push("", "## Recent Filings", "", "| Date | Form | Dilution Flag |", "| --- | --- | --- |");
        for (const f of filings.slice(0, 12)) {
          lines.push(`| ${f.filingDate} | ${f.form} | ${f.isDilutionFiling ? "Yes" : "No"} |`);
        }
      }

      lines.push("", "---", "Source: kkval.com (public company financial filings).");
      return markdownResponse(lines.join("\n"));
    }

    const compareMatch = /^\/compare\/([^/]+)$/.exec(cleanPath);
    if (compareMatch) {
      const parsedTickers = parseCompareTickers(safeDecode(compareMatch[1]));
      const canonical = parsedTickers
        ? canonicalizeCompareTickers(parsedTickers)
        : null;
      if (!canonical) {
        return markdownResponse("# 404 Not Found\n\nInvalid compare pair.", {
          status: 404,
          cacheControl: "public, max-age=300",
        });
      }

      const profiles = await Promise.all(
        canonical.tickers.map((t) =>
          getCompanyWithSnapshot(t, { allowOnDemand: true }),
        ),
      );
      if (profiles.some((p) => !p)) {
        return markdownResponse(
          `# 404 Not Found\n\nOne or more tickers in \`${canonical.slug}\` were not found.`,
          {
            status: 404,
            cacheControl: "public, max-age=300",
          },
        );
      }

      const headerCols = canonical.tickers.map((t) => t).join(" | ");
      const sepCols = canonical.tickers.map(() => "---").join(" | ");
      const row = (label: string, vals: string[]) =>
        `| ${label} | ${vals.join(" | ")} |`;

      const lines = [
        `# Compare ${canonical.tickers.join(" vs ")} — Financial Health & Dilution`,
        "",
        `Canonical URL: ${absoluteUrl(localizePath(`/compare/${canonical.slug}`, locale))}`,
        "",
        `| Metric | ${headerCols} |`,
        `| --- | ${sepCols} |`,
        row(
          "Company",
          profiles.map((p) => cleanCompanyName(p!.company.name) || p!.company.name),
        ),
        row(
          "Verdict",
          profiles.map((p) => p!.snapshot?.verdict ?? "--"),
        ),
        row(
          "Cash Runway",
          profiles.map((p) => {
            const s = p!.snapshot;
            if (!s) return "--";
            if (s.isCashFlowPositive) return "CF+";
            return s.cashRunwayMonths != null
              ? `${s.cashRunwayMonths.toFixed(1)} mo`
              : "--";
          }),
        ),
        row(
          "Total Liquidity",
          profiles.map((p) =>
            formatCompactCurrency(
              p!.snapshot?.totalLiquidityNative ?? p!.snapshot?.totalLiquidityUsd,
              p!.company.reportingCurrency || "USD",
              locale,
            ),
          ),
        ),
        row(
          "1Y Share Dilution",
          profiles.map((p) =>
            p!.snapshot?.possibleReverseSplit
              ? "Rev Split"
              : formatPercent(p!.snapshot?.shareDilution1yPct),
          ),
        ),
        row(
          "TTM Free Cash Flow",
          profiles.map((p) =>
            formatCompactCurrency(
              p!.snapshot?.fcfTtmNative ?? p!.snapshot?.fcfTtmUsd,
              p!.company.reportingCurrency || "USD",
              locale,
            ),
          ),
        ),
        row(
          "Offering Filings (12m)",
          profiles.map((p) => String(p!.snapshot?.offeringFilings12m ?? 0)),
        ),
        "",
        "---",
        "Source: kkval.com (public company financial filings).",
      ];
      return markdownResponse(lines.join("\n"));
    }

    return markdownResponse(
      "# Not Found\n\nNo Markdown representation for this path.",
      {
        status: 404,
        cacheControl: "public, max-age=300",
      },
    );
  } catch {
    return markdownResponse(
      "# Temporarily Unavailable\n\nUnable to render Markdown view right now.",
      {
        status: 503,
        cacheControl: "no-store",
      },
    );
  }
}
