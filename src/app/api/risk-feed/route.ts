import { NextResponse, type NextRequest } from "next/server";
import { parseRiskFeedParams } from "@/lib/risk-feed/spec";
import { queryRiskFeed, queryWatchlistTickers } from "@/lib/queries/risk-feed";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tickersParam = searchParams.get("tickers");

  if (tickersParam !== null) {
    const tickers = tickersParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const rows = await queryWatchlistTickers(tickers);
    return NextResponse.json(
      {
        rows,
        totalCount: rows.length,
        limit: rows.length,
        offset: 0,
        hasMore: false,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const params = parseRiskFeedParams(searchParams);
  const data = await queryRiskFeed(params);

  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=300",
    },
  });
}
