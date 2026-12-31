import {
  and,
  asc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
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
  type EntityClass,
  type HealthVerdict,
  type MarginTrend,
} from "@/db/schema";
import { getFuzzyCompanyTickers } from "@/lib/queries/companies";
import { compactSearchText, stripSearchPunctuation } from "@/lib/search-engine";
import type {
  CustomScreenerFilters,
  ScreenerSortDir,
  ScreenerSortKey,
} from "@/lib/screener";

export interface CustomScreenerRowItem {
  cik: string;
  ticker: string;
  name: string;
  exchange: string | null;
  entityClass: EntityClass;
  sicDescription: string | null;
  verdict: HealthVerdict;
  cashRunwayMonths: number | null;
  isCashFlowPositive: boolean | null;
  possibleReverseSplit: boolean;
  shareDilution1yPct: number | null;
  totalLiquidityUsd: number | null;
  netCashUsd: number | null;
  debtToCashRatio: number | null;
  fcfTtmUsd: number | null;
  revenueTtmUsd: number | null;
  revenueGrowthYoyPct: number | null;
  operatingMarginPct: number | null;
  netMarginPct: number | null;
  marginTrend: MarginTrend;
  offeringFilings12m: number;
  insiderNetBuy90dUsd: number | null;
  insiderBuyCount90d: number;
  topInstitutionalCount: number;
}

export interface CustomScreenerResponse {
  rows: CustomScreenerRowItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function buildOrderBy(sort: ScreenerSortKey, dir: ScreenerSortDir): SQL[] {
  const directionSql = dir === "asc" ? sql.raw("ASC") : sql.raw("DESC");

  switch (sort) {
    case "ticker":
      return [
        dir === "asc" ? asc(companies.ticker) : sql`${companies.ticker} DESC`,
      ];
    case "runway": {
      const expr = sql`CASE WHEN ${companyHealthSnapshots.isCashFlowPositive} = true THEN 1000000000.0 ELSE ${companyHealthSnapshots.cashRunwayMonths} END`;
      return [sql`${expr} ${directionSql} NULLS LAST`, asc(companies.ticker)];
    }
    case "dilution": {
      const expr = sql`CASE WHEN ${companyHealthSnapshots.possibleReverseSplit} = true THEN NULL ELSE ${companyHealthSnapshots.shareDilution1yPct} END`;
      return [sql`${expr} ${directionSql} NULLS LAST`, asc(companies.ticker)];
    }
    case "fcf":
      return [
        sql`${companyHealthSnapshots.fcfTtmUsd} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "revenue":
      return [
        sql`${companyHealthSnapshots.revenueTtmUsd} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "revGrowth":
      return [
        sql`${companyHealthSnapshots.revenueGrowthYoyPct} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "netMargin":
      return [
        sql`${companyHealthSnapshots.netMarginPct} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "debtCash":
      return [
        sql`${companyHealthSnapshots.debtToCashRatio} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "netCash":
      return [
        sql`${companyHealthSnapshots.netCashUsd} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "insiderNet":
      return [
        sql`${companyHealthSnapshots.insiderNetBuy90dUsd} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
    case "liquidity":
    default:
      return [
        sql`${companyHealthSnapshots.totalLiquidityUsd} ${directionSql} NULLS LAST`,
        asc(companies.ticker),
      ];
  }
}

export async function runCustomScreener(
  filters: CustomScreenerFilters,
): Promise<CustomScreenerResponse> {
  const pageSize = Math.min(100, Math.max(10, Math.floor(filters.pageSize || 50)));
  const requestedPage = Math.max(1, Math.floor(filters.page || 1));

  try {
    const conditions: SQL[] = [];

    const includesSpacOrExcluded =
      filters.entityClasses.includes("spac") ||
      filters.verdicts.includes("excluded");
    if (!includesSpacOrExcluded) {
      conditions.push(eq(companies.isIndexable, true));
    }

    const q = filters.q.trim();
    if (q) {
      const esc = q.replace(/[\\%_]/g, "\\$&");
      const pattern = `%${esc}%`;
      const compactUpper = compactSearchText(q).toUpperCase().replace(/[\\%_]/g, "\\$&");
      const pfQ = stripSearchPunctuation(q);
      const pfTokens = pfQ.split(" ").filter(Boolean).slice(0, 4);
      const foldedNameCond =
        pfTokens.length > 1
          ? and(
              ...pfTokens.map(
                (tok) =>
                  sql`regexp_replace(LOWER(${companies.name}), '[''’\`"/.:\\-_,!?()&]+', '', 'g') LIKE ${`%${tok.replace(/[\\%_]/g, "\\$&")}%`} ESCAPE '\\'`,
              ),
            )
          : sql`regexp_replace(LOWER(${companies.name}), '[''’\`"/.:\\-_,!?()&]+', '', 'g') LIKE ${`%${pfQ.replace(/[\\%_]/g, "\\$&")}%`} ESCAPE '\\'`;
      const fuzzyTickers =
        pfQ.length >= 3 ? await getFuzzyCompanyTickers(q, 25) : [];
      const searchCond = or(
        ilike(companies.ticker, pattern),
        ...(compactUpper.length >= 2
          ? [
              sql`UPPER(REPLACE(REPLACE(${companies.ticker}, '.', ''), '-', '')) LIKE ${`%${compactUpper}%`} ESCAPE '\\'`,
            ]
          : []),
        ilike(companies.name, pattern),
        foldedNameCond,
        ilike(companies.sicDescription, pattern),
        ...(fuzzyTickers.length > 0
          ? [inArray(companies.ticker, fuzzyTickers)]
          : []),
      );
      if (searchCond) conditions.push(searchCond);
    }

    if (filters.verdicts.length > 0) {
      conditions.push(inArray(companyHealthSnapshots.verdict, filters.verdicts));
    }

    if (filters.entityClasses.length > 0) {
      conditions.push(inArray(companies.entityClass, filters.entityClasses));
    }

    if (filters.exchange) {
      conditions.push(ilike(companies.exchange, `%${filters.exchange}%`));
    }

    if (filters.cashFlow === "positive") {
      conditions.push(eq(companyHealthSnapshots.isCashFlowPositive, true));
    } else if (filters.cashFlow === "burning") {
      conditions.push(eq(companyHealthSnapshots.isCashFlowPositive, false));
    }

    if (filters.runwayMin !== null) {
      if (filters.cashFlow === "burning") {
        conditions.push(
          and(
            isNotNull(companyHealthSnapshots.cashRunwayMonths),
            gte(companyHealthSnapshots.cashRunwayMonths, filters.runwayMin),
          )!,
        );
      } else {
        conditions.push(
          or(
            eq(companyHealthSnapshots.isCashFlowPositive, true),
            and(
              isNotNull(companyHealthSnapshots.cashRunwayMonths),
              gte(companyHealthSnapshots.cashRunwayMonths, filters.runwayMin),
            ),
          )!,
        );
      }
    }

    if (filters.runwayMax !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.cashRunwayMonths),
          lte(companyHealthSnapshots.cashRunwayMonths, filters.runwayMax),
        )!,
      );
    }

    if (filters.liquidityMinM !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.totalLiquidityUsd),
          gte(
            companyHealthSnapshots.totalLiquidityUsd,
            filters.liquidityMinM * 1_000_000,
          ),
        )!,
      );
    }

    if (filters.liquidityMaxM !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.totalLiquidityUsd),
          lte(
            companyHealthSnapshots.totalLiquidityUsd,
            filters.liquidityMaxM * 1_000_000,
          ),
        )!,
      );
    }

    if (filters.netCashPositive) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.netCashUsd),
          gt(companyHealthSnapshots.netCashUsd, 0),
        )!,
      );
    }

    if (filters.dilutionMin !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.shareDilution1yPct),
          gte(companyHealthSnapshots.shareDilution1yPct, filters.dilutionMin),
        )!,
      );
    }

    if (filters.dilutionMax !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.shareDilution1yPct),
          lte(companyHealthSnapshots.shareDilution1yPct, filters.dilutionMax),
        )!,
      );
    }

    if (filters.excludeReverseSplit) {
      conditions.push(eq(companyHealthSnapshots.possibleReverseSplit, false));
    }

    if (filters.debtCashMax !== null) {
      conditions.push(
        and(
          ne(companies.entityClass, "financial"),
          isNotNull(companyHealthSnapshots.totalLiquidityUsd),
          or(
            isNull(companyHealthSnapshots.debtToCashRatio),
            lte(companyHealthSnapshots.debtToCashRatio, filters.debtCashMax),
          ),
        )!,
      );
    }

    if (filters.offeringsMax !== null) {
      conditions.push(
        lte(companyHealthSnapshots.offeringFilings12m, filters.offeringsMax),
      );
    }

    if (filters.fcfMinM !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.fcfTtmUsd),
          gte(companyHealthSnapshots.fcfTtmUsd, filters.fcfMinM * 1_000_000),
        )!,
      );
    }

    if (filters.revenueMinM !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.revenueTtmUsd),
          gte(
            companyHealthSnapshots.revenueTtmUsd,
            filters.revenueMinM * 1_000_000,
          ),
        )!,
      );
    }

    if (filters.revGrowthMin !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.revenueGrowthYoyPct),
          gte(
            companyHealthSnapshots.revenueGrowthYoyPct,
            filters.revGrowthMin,
          ),
        )!,
      );
    }

    if (filters.netMarginMin !== null) {
      conditions.push(
        and(
          isNotNull(companyHealthSnapshots.netMarginPct),
          gte(companyHealthSnapshots.netMarginPct, filters.netMarginMin),
        )!,
      );
    }

    if (filters.marginTrend !== "all") {
      conditions.push(
        eq(companyHealthSnapshots.marginTrend, filters.marginTrend),
      );
    }

    if (filters.insiderActivity === "net_buying") {
      conditions.push(
        and(
          gte(companyHealthSnapshots.insiderBuyCount90d, 1),
          gte(companyHealthSnapshots.insiderNetBuy90dUsd, 0),
        )!,
      );
    } else if (filters.insiderActivity === "any_buys") {
      conditions.push(gte(companyHealthSnapshots.insiderBuyCount90d, 1));
    } else if (filters.insiderActivity === "net_selling") {
      conditions.push(
        and(
          gte(companyHealthSnapshots.insiderSellCount90d, 1),
          lt(companyHealthSnapshots.insiderNetBuy90dUsd, 0),
        )!,
      );
    }

    if (filters.minInstitutions !== null) {
      conditions.push(
        gte(companyHealthSnapshots.topInstitutionalCount, filters.minInstitutions),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const orderBy = buildOrderBy(filters.sort, filters.dir);

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(companyHealthSnapshots)
      .innerJoin(companies, eq(companyHealthSnapshots.cik, companies.cik))
      .where(whereClause);

    const totalCount = countRow?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    const rows = await db
      .select({
        cik: companies.cik,
        ticker: companies.ticker,
        name: companies.name,
        exchange: companies.exchange,
        entityClass: companies.entityClass,
        sicDescription: companies.sicDescription,
        verdict: companyHealthSnapshots.verdict,
        cashRunwayMonths: companyHealthSnapshots.cashRunwayMonths,
        isCashFlowPositive: companyHealthSnapshots.isCashFlowPositive,
        possibleReverseSplit: companyHealthSnapshots.possibleReverseSplit,
        shareDilution1yPct: companyHealthSnapshots.shareDilution1yPct,
        totalLiquidityUsd: companyHealthSnapshots.totalLiquidityUsd,
        netCashUsd: companyHealthSnapshots.netCashUsd,
        debtToCashRatio: companyHealthSnapshots.debtToCashRatio,
        fcfTtmUsd: companyHealthSnapshots.fcfTtmUsd,
        revenueTtmUsd: companyHealthSnapshots.revenueTtmUsd,
        revenueGrowthYoyPct: companyHealthSnapshots.revenueGrowthYoyPct,
        operatingMarginPct: companyHealthSnapshots.operatingMarginPct,
        netMarginPct: companyHealthSnapshots.netMarginPct,
        marginTrend: companyHealthSnapshots.marginTrend,
        offeringFilings12m: companyHealthSnapshots.offeringFilings12m,
        insiderNetBuy90dUsd: companyHealthSnapshots.insiderNetBuy90dUsd,
        insiderBuyCount90d: companyHealthSnapshots.insiderBuyCount90d,
        topInstitutionalCount: companyHealthSnapshots.topInstitutionalCount,
      })
      .from(companyHealthSnapshots)
      .innerJoin(companies, eq(companyHealthSnapshots.cik, companies.cik))
      .where(whereClause)
      .orderBy(...orderBy)
      .offset(offset)
      .limit(pageSize);

    return {
      rows,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  } catch {
    return {
      rows: [],
      totalCount: 0,
      page: 1,
      pageSize,
      totalPages: 1,
    };
  }
}
