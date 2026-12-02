import { NextResponse } from "next/server";
import { runCustomScreener } from "@/lib/queries/screener";
import { parseScreenerSearchParams } from "@/lib/screener";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const filters = parseScreenerSearchParams(searchParams);
  const result = await runCustomScreener(filters);

  return NextResponse.json(
    {
      ...result,
      filters,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    },
  );
}
