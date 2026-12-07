import { NextResponse } from "next/server";
import { getFullCompanyProfile } from "@/lib/queries/companies";
import { isValidTickerShape } from "@/lib/sec/ticker-directory";
import { buildCalculatorPresetFromProfile } from "@/lib/valuation/dcf";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticker: string }> },
) {
  const { ticker: rawTicker } = await params;
  const ticker = rawTicker.trim().toUpperCase();

  if (!isValidTickerShape(ticker)) {
    return NextResponse.json({ error: "invalid_ticker" }, { status: 400 });
  }

  const profile = await getFullCompanyProfile(ticker, {
    allowOnDemand: true,
  });

  if (!profile) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const preset = buildCalculatorPresetFromProfile(profile);
  return NextResponse.json(preset, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
