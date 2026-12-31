import {
  fetchCompanyTickersExchange,
  type SecTickerExchangeRow,
} from "@/lib/sec/client";
import { isValidTickerShape } from "@/lib/sec/ticker-shape";
import {
  compactSearchText,
  createSearchIndex,
  type SearchIndex,
} from "@/lib/search-engine";

export { isValidTickerShape };

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface DirectoryCache {
  rows: SecTickerExchangeRow[];
  byTicker: Map<string, SecTickerExchangeRow>;
  searchIndex: SearchIndex<SecTickerExchangeRow> | null;
  fetchedAt: number;
  inFlight: Promise<DirectoryCache | null> | null;
}

const globalForDir = globalThis as typeof globalThis & {
  __kkvalTickerDirectory?: DirectoryCache;
};

async function loadDirectory(): Promise<DirectoryCache | null> {
  const existing = globalForDir.__kkvalTickerDirectory;
  if (existing && existing.rows.length > 0 && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const state: DirectoryCache = existing ?? {
    rows: [],
    byTicker: new Map(),
    searchIndex: null,
    fetchedAt: 0,
    inFlight: null,
  };
  globalForDir.__kkvalTickerDirectory = state;

  state.inFlight = (async () => {
    try {
      const rows = await fetchCompanyTickersExchange();
      if (rows.length > 0) {
        const byTicker = new Map<string, SecTickerExchangeRow>();
        for (const r of rows) {
          if (!byTicker.has(r.ticker)) {
            byTicker.set(r.ticker, r);
          }
        }
        state.rows = rows;
        state.byTicker = byTicker;
        state.searchIndex = createSearchIndex(rows, {
          fields: [
            { name: "ticker", get: (r) => r.ticker, weight: 3.0 },
            { name: "name", get: (r) => r.name, weight: 2.2 },
          ],
        });
        state.fetchedAt = Date.now();
      }
      return state;
    } catch {
      return state.rows.length > 0 ? state : null;
    } finally {
      state.inFlight = null;
    }
  })();

  return state.inFlight;
}

export async function lookupSecTicker(
  rawTicker: string,
): Promise<SecTickerExchangeRow | null> {
  const upper = rawTicker.trim().toUpperCase();
  if (!isValidTickerShape(upper)) return null;

  const dir = await loadDirectory();
  if (!dir) return null;
  return dir.byTicker.get(upper) ?? null;
}

export function rankTickerMatches<
  T extends { ticker: string; name: string; exchange: string | null },
>(rows: readonly T[], query: string, limit = 10): T[] {
  const q = query.trim();
  if (!q) return [];
  const upper = q.toUpperCase();
  const compactUpper = compactSearchText(q).toUpperCase();

  const exact: T[] = [];
  const compactExact: T[] = [];
  const prefix: T[] = [];
  const seen = new Set<string>();
  const remaining: T[] = [];

  for (const r of rows) {
    const tUpper = r.ticker.toUpperCase();
    const tCompact = compactSearchText(r.ticker).toUpperCase();
    if (seen.has(tUpper)) continue;
    if (tUpper === upper) {
      seen.add(tUpper);
      exact.push(r);
    } else if (compactUpper.length >= 2 && tCompact === compactUpper) {
      seen.add(tUpper);
      compactExact.push(r);
    } else if (
      tUpper.startsWith(upper) ||
      (compactUpper.length >= 2 && tCompact.startsWith(compactUpper))
    ) {
      seen.add(tUpper);
      prefix.push(r);
    } else {
      seen.add(tUpper);
      remaining.push(r);
    }
  }

  prefix.sort(
    (a, b) => a.ticker.length - b.ticker.length || a.ticker.localeCompare(b.ticker),
  );

  const out: T[] = [...exact, ...compactExact, ...prefix];
  if (out.length < limit && remaining.length > 0) {
    const hits = createSearchIndex(remaining, {
      fields: [
        { name: "name", get: (r) => r.name, weight: 3 },
        { name: "ticker", get: (r) => r.ticker, weight: 2 },
      ],
    }).searchItems(q, { limit: limit - out.length });
    out.push(...hits);
  }

  return out.slice(0, limit);
}

export async function searchSecTickerDirectory(
  query: string,
  limit = 10,
): Promise<SecTickerExchangeRow[]> {
  const q = query.trim();
  if (!q) return [];
  const dir = await loadDirectory();
  if (!dir) return [];
  const hits = dir.searchIndex
    ? dir.searchIndex.searchItems(q, { limit: Math.max(limit * 3, 30) })
    : dir.rows;
  return rankTickerMatches(hits, q, limit);
}
