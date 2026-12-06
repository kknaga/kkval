import { findCompanyByTickerOrAlias } from "@/lib/queries/companies";
import { isValidTickerShape } from "@/lib/sec/ticker-directory";

export async function findLegacyValuationTicker(segment: string): Promise<string | null> {
  let slug: string;
  try {
    slug = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (slug.includes("/")) return null;

  // Company names may have changed, and tickers can contain hyphens themselves.
  // Check the longest ticker suffix first (for example BRK-B before B).
  const parts = slug.split("-");
  const candidates: string[] = [];
  for (let i = parts.length - 1, suffix = ""; i > 0; i--) {
    suffix = suffix ? `${parts[i]}-${suffix}` : parts[i];
    if (!parts[i] || !isValidTickerShape(suffix)) break;
    if (parts[i - 1]) candidates.push(suffix.replaceAll(".", "-"));
  }

  for (const ticker of candidates.reverse()) {
    const company = await findCompanyByTickerOrAlias(ticker);
    if (company) return company.ticker;
  }
  return null;
}
