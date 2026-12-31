import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import {
  companies,
  companyHealthSnapshots,
  recentFilings,
  type EntityClass,
  type HealthVerdict,
} from "@/db/schema";
import { getFuzzyCompanyTickers } from "@/lib/queries/companies";
import { compactSearchText, stripSearchPunctuation } from "@/lib/search-engine";
import { buildSecFilingUrl } from "@/lib/sec/client";
import type { RiskFeedParams } from "@/lib/risk-feed/spec";

export interface RiskFeedRow {
  id: string;
  cik: string;
  ticker: string;
  name: string;
  exchange: string | null;
  entityClass: EntityClass;
  verdict: HealthVerdict | null;
  filedDate: string | null;
  form: string | null;
  filingDescription: string | null;
  filingUrl: string | null;
  cashRunwayMonths: number | null;
  isCashFlowPositive: boolean | null;
  shareDilution1yPct: number | null;
  possibleReverseSplit: boolean;
  totalLiquidityUsd: number | null;
  netCashUsd: number | null;
  fcfTtmUsd: number | null;
  offeringFilings12m: number;
}

export interface RiskFeedResponse {
  rows: RiskFeedRow[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const feedCache = new Map<
  string,
  { expiresAt: number; value: RiskFeedResponse }
>();

function getCached(key: string): RiskFeedResponse | null {
  const hit = feedCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    feedCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key: string, value: RiskFeedResponse) {
  if (feedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = feedCache.keys().next().value;
    if (oldestKey) feedCache.delete(oldestKey);
  }
  feedCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value,
  });
}

function buildCommonCompanyConditions(
  params: RiskFeedParams,
  fuzzyTickers: readonly string[] = [],
): SQL[] {
  const conditions: SQL[] = [eq(companies.isIndexable, true)];

  if (params.entity !== "all") {
    conditions.push(eq(companies.entityClass, params.entity));
  }

  if (params.verdict !== "all") {
    conditions.push(eq(companyHealthSnapshots.verdict, params.verdict));
  }

  if (params.q.length > 0) {
    const rawQ = params.q.trim();
    const esc = rawQ.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${esc}%`;
    const compactUpper = compactSearchText(rawQ).toUpperCase().replace(/[\\%_]/g, "\\$&");
    const pfPat = `%${stripSearchPunctuation(rawQ).replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(companies.ticker, pattern),
        ...(compactUpper.length >= 2
          ? [
              sql`UPPER(REPLACE(REPLACE(${companies.ticker}, '.', ''), '-', '')) LIKE ${`%${compactUpper}%`} ESCAPE '\\'`,
            ]
          : []),
        ilike(companies.name, pattern),
        sql`regexp_replace(LOWER(${companies.name}), '[''’\`"/.:\\-_,!?()&]+', '', 'g') LIKE ${pfPat} ESCAPE '\\'`,
        ...(fuzzyTickers.length > 0
          ? [inArray(companies.ticker, [...fuzzyTickers])]
          : []),
      )!,
    );
  }

  return conditions;
}

async function resolveFuzzyTickersForFeed(q: string): Promise<string[]> {
  if (stripSearchPunctuation(q).length < 3) return [];
  return getFuzzyCompanyTickers(q, 25);
}

async function queryDilutionFilingsFeed(
  params: RiskFeedParams,
): Promise<RiskFeedResponse> {
  const fuzzyTickers = params.q.trim()
    ? await resolveFuzzyTickersForFeed(params.q)
    : [];
  const conditions: SQL[] = [
    eq(recentFilings.isDilutionFiling, true),
    ...buildCommonCompanyConditions(params, fuzzyTickers),
  ];

  const whereClause = and(...conditions);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(recentFilings)
    .innerJoin(companies, eq(recentFilings.cik, companies.cik))
    .leftJoin(
      companyHealthSnapshots,
      eq(companies.cik, companyHealthSnapshots.cik),
    )
    .where(whereClause);

  const totalCount = countRow?.count ?? 0;

  const rawRows = await db
    .select({
      accn: recentFilings.accn,
      cik: companies.cik,
      ticker: companies.ticker,
      name: companies.name,
      exchange: companies.exchange,
      entityClass: companies.entityClass,
      verdict: companyHealthSnapshots.verdict,
      filedDate: recentFilings.filingDate,
      form: recentFilings.form,
      description: recentFilings.description,
      primaryDocument: recentFilings.primaryDocument,
      cashRunwayMonths: companyHealthSnapshots.cashRunwayMonths,
      isCashFlowPositive: companyHealthSnapshots.isCashFlowPositive,
      shareDilution1yPct: companyHealthSnapshots.shareDilution1yPct,
      possibleReverseSplit: companyHealthSnapshots.possibleReverseSplit,
      totalLiquidityUsd: companyHealthSnapshots.totalLiquidityUsd,
      netCashUsd: companyHealthSnapshots.netCashUsd,
      fcfTtmUsd: companyHealthSnapshots.fcfTtmUsd,
      offeringFilings12m: companyHealthSnapshots.offeringFilings12m,
    })
    .from(recentFilings)
    .innerJoin(companies, eq(recentFilings.cik, companies.cik))
    .leftJoin(
      companyHealthSnapshots,
      eq(companies.cik, companyHealthSnapshots.cik),
    )
    .where(whereClause)
    .orderBy(desc(recentFilings.filingDate), desc(recentFilings.accn))
    .offset(params.offset)
    .limit(params.limit);

  const rows: RiskFeedRow[] = rawRows.map((row) => ({
    id: row.accn,
    cik: row.cik,
    ticker: row.ticker,
    name: row.name,
    exchange: row.exchange,
    entityClass: row.entityClass,
    verdict: row.verdict ?? null,
    filedDate: row.filedDate,
    form: row.form,
    filingDescription: row.description,
    filingUrl: buildSecFilingUrl(row.cik, row.accn, row.primaryDocument),
    cashRunwayMonths: row.cashRunwayMonths ?? null,
    isCashFlowPositive: row.isCashFlowPositive ?? null,
    shareDilution1yPct: row.shareDilution1yPct ?? null,
    possibleReverseSplit: Boolean(row.possibleReverseSplit),
    totalLiquidityUsd: row.totalLiquidityUsd ?? null,
    netCashUsd: row.netCashUsd ?? null,
    fcfTtmUsd: row.fcfTtmUsd ?? null,
    offeringFilings12m: row.offeringFilings12m ?? 0,
  }));

  return {
    rows,
    totalCount,
    limit: params.limit,
    offset: params.offset,
    hasMore: params.offset + rows.length < totalCount,
  };
}

function getSnapshotPresetSpec(preset: RiskFeedParams["preset"]): {
  conditions: SQL[];
  orderBy: SQL[];
} {
  switch (preset) {
    case "critical_runway":
      return {
        conditions: [
          ne(companies.entityClass, "spac"),
          ne(companies.entityClass, "financial"),
          eq(companyHealthSnapshots.isCashFlowPositive, false),
          isNotNull(companyHealthSnapshots.cashRunwayMonths),
          lt(companyHealthSnapshots.cashRunwayMonths, 12),
        ],
        orderBy: [
          asc(companyHealthSnapshots.cashRunwayMonths),
          desc(companyHealthSnapshots.offeringFilings12m),
          asc(companies.ticker),
        ],
      };

    case "heavy_dilution":
      return {
        conditions: [
          ne(companies.entityClass, "spac"),
          ne(companies.entityClass, "financial"),
          eq(companyHealthSnapshots.possibleReverseSplit, false),
          isNotNull(companyHealthSnapshots.shareDilution1yPct),
          gte(companyHealthSnapshots.shareDilution1yPct, 5),
        ],
        orderBy: [
          desc(companyHealthSnapshots.shareDilution1yPct),
          desc(companyHealthSnapshots.offeringFilings12m),
          asc(companies.ticker),
        ],
      };

    case "biotech_runway":
      return {
        conditions: [eq(companies.entityClass, "biotech")],
        orderBy: [
          sql`CASE WHEN ${companyHealthSnapshots.isCashFlowPositive} = true THEN 1000000000.0 ELSE ${companyHealthSnapshots.cashRunwayMonths} END ASC NULLS LAST`,
          asc(companies.ticker),
        ],
      };

    case "net_cash":
      return {
        conditions: [
          ne(companies.entityClass, "financial"),
          eq(companyHealthSnapshots.isCashFlowPositive, true),
          isNotNull(companyHealthSnapshots.netCashUsd),
          gte(companyHealthSnapshots.netCashUsd, 0),
          isNotNull(companyHealthSnapshots.debtToCashRatio),
          lt(companyHealthSnapshots.debtToCashRatio, 0.35),
        ],
        orderBy: [desc(companyHealthSnapshots.netCashUsd), asc(companies.ticker)],
      };

    case "buybacks":
      return {
        conditions: [
          ne(companies.entityClass, "spac"),
          ne(companies.entityClass, "financial"),
          eq(companyHealthSnapshots.possibleReverseSplit, false),
          isNotNull(companyHealthSnapshots.shareDilution1yPct),
          lte(companyHealthSnapshots.shareDilution1yPct, -1),
        ],
        orderBy: [
          asc(companyHealthSnapshots.shareDilution1yPct),
          desc(companyHealthSnapshots.fcfTtmUsd),
          asc(companies.ticker),
        ],
      };

    default:
      return {
        conditions: [],
        orderBy: [desc(companies.lastFilingDate), asc(companies.ticker)],
      };
  }
}

export async function queryRiskFeed(
  params: RiskFeedParams,
): Promise<RiskFeedResponse> {
  const cacheKey = JSON.stringify(params);
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    if (params.preset === "dilution_filings") {
      const result = await queryDilutionFilingsFeed(params);
      setCached(cacheKey, result);
      return result;
    }

    const spec = getSnapshotPresetSpec(params.preset);
    const fuzzyTickers = params.q.trim()
      ? await resolveFuzzyTickersForFeed(params.q)
      : [];
    const conditions: SQL[] = [
      ...buildCommonCompanyConditions(params, fuzzyTickers),
      ...spec.conditions,
    ];
    const whereClause = and(...conditions);

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(companyHealthSnapshots)
      .innerJoin(companies, eq(companyHealthSnapshots.cik, companies.cik))
      .where(whereClause);

    const totalCount = countRow?.count ?? 0;

    const rawRows = await db
      .select({
        cik: companies.cik,
        ticker: companies.ticker,
        name: companies.name,
        exchange: companies.exchange,
        entityClass: companies.entityClass,
        verdict: companyHealthSnapshots.verdict,
        filedDate: companies.lastFilingDate,
        cashRunwayMonths: companyHealthSnapshots.cashRunwayMonths,
        isCashFlowPositive: companyHealthSnapshots.isCashFlowPositive,
        shareDilution1yPct: companyHealthSnapshots.shareDilution1yPct,
        possibleReverseSplit: companyHealthSnapshots.possibleReverseSplit,
        totalLiquidityUsd: companyHealthSnapshots.totalLiquidityUsd,
        netCashUsd: companyHealthSnapshots.netCashUsd,
        fcfTtmUsd: companyHealthSnapshots.fcfTtmUsd,
        offeringFilings12m: companyHealthSnapshots.offeringFilings12m,
      })
      .from(companyHealthSnapshots)
      .innerJoin(companies, eq(companyHealthSnapshots.cik, companies.cik))
      .where(whereClause)
      .orderBy(...spec.orderBy)
      .offset(params.offset)
      .limit(params.limit);

    const rows: RiskFeedRow[] = rawRows.map((row) => ({
      id: row.cik,
      cik: row.cik,
      ticker: row.ticker,
      name: row.name,
      exchange: row.exchange,
      entityClass: row.entityClass,
      verdict: row.verdict,
      filedDate: row.filedDate,
      form: null,
      filingDescription: null,
      filingUrl: null,
      cashRunwayMonths: row.cashRunwayMonths,
      isCashFlowPositive: row.isCashFlowPositive,
      shareDilution1yPct: row.shareDilution1yPct,
      possibleReverseSplit: row.possibleReverseSplit,
      totalLiquidityUsd: row.totalLiquidityUsd,
      netCashUsd: row.netCashUsd,
      fcfTtmUsd: row.fcfTtmUsd,
      offeringFilings12m: row.offeringFilings12m,
    }));

    const result: RiskFeedResponse = {
      rows,
      totalCount,
      limit: params.limit,
      offset: params.offset,
      hasMore: params.offset + rows.length < totalCount,
    };
    setCached(cacheKey, result);
    return result;
  } catch {
    return {
      rows: [],
      totalCount: 0,
      limit: params.limit,
      offset: params.offset,
      hasMore: false,
    };
  }
}

export async function queryWatchlistTickers(
  rawTickers: string[],
): Promise<RiskFeedRow[]> {
  const cleaned = Array.from(
    new Set(
      rawTickers
        .map((t) => t.trim().toUpperCase())
        .filter((t) => /^[A-Z0-9.-]{1,12}$/.test(t)),
    ),
  ).slice(0, 100);

  if (cleaned.length === 0) return [];

  try {
    const rawRows = await db
      .select({
        cik: companies.cik,
        ticker: companies.ticker,
        name: companies.name,
        exchange: companies.exchange,
        entityClass: companies.entityClass,
        verdict: companyHealthSnapshots.verdict,
        filedDate: companies.lastFilingDate,
        cashRunwayMonths: companyHealthSnapshots.cashRunwayMonths,
        isCashFlowPositive: companyHealthSnapshots.isCashFlowPositive,
        shareDilution1yPct: companyHealthSnapshots.shareDilution1yPct,
        possibleReverseSplit: companyHealthSnapshots.possibleReverseSplit,
        totalLiquidityUsd: companyHealthSnapshots.totalLiquidityUsd,
        netCashUsd: companyHealthSnapshots.netCashUsd,
        fcfTtmUsd: companyHealthSnapshots.fcfTtmUsd,
        offeringFilings12m: companyHealthSnapshots.offeringFilings12m,
      })
      .from(companies)
      .leftJoin(
        companyHealthSnapshots,
        eq(companies.cik, companyHealthSnapshots.cik),
      )
      .where(inArray(companies.ticker, cleaned))
      .orderBy(asc(companies.ticker));

    return rawRows.map((row) => ({
      id: row.cik,
      cik: row.cik,
      ticker: row.ticker,
      name: row.name,
      exchange: row.exchange,
      entityClass: row.entityClass,
      verdict: row.verdict ?? null,
      filedDate: row.filedDate,
      form: null,
      filingDescription: null,
      filingUrl: null,
      cashRunwayMonths: row.cashRunwayMonths ?? null,
      isCashFlowPositive: row.isCashFlowPositive ?? null,
      shareDilution1yPct: row.shareDilution1yPct ?? null,
      possibleReverseSplit: Boolean(row.possibleReverseSplit),
      totalLiquidityUsd: row.totalLiquidityUsd ?? null,
      netCashUsd: row.netCashUsd ?? null,
      fcfTtmUsd: row.fcfTtmUsd ?? null,
      offeringFilings12m: row.offeringFilings12m ?? 0,
    }));
  } catch {
    return [];
  }
}
