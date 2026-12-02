import type { EntityClass, HealthVerdict, MarginTrend } from "@/db/schema";

export type ScreenerSlug =
  | "small-caps-under-12-months-cash"
  | "highest-share-dilution-small-caps"
  | "cash-rich-debt-free-small-caps"
  | "recent-insider-buying-small-caps"
  | "positive-free-cash-flow-small-caps"
  | "foreign-adrs-financial-health";

export const SCREENER_SLUGS: readonly ScreenerSlug[] = [
  "small-caps-under-12-months-cash",
  "highest-share-dilution-small-caps",
  "cash-rich-debt-free-small-caps",
  "recent-insider-buying-small-caps",
  "positive-free-cash-flow-small-caps",
  "foreign-adrs-financial-health",
] as const;

export type BonusScreenerPresetId =
  | "high-growth-profitable"
  | "share-buyback-leaders"
  | "funded-biotech";

export type ScreenerPresetId = ScreenerSlug | BonusScreenerPresetId;

export const BONUS_PRESET_IDS: readonly BonusScreenerPresetId[] = [
  "high-growth-profitable",
  "share-buyback-leaders",
  "funded-biotech",
] as const;

export const ALL_PRESET_IDS: readonly ScreenerPresetId[] = [
  ...SCREENER_SLUGS,
  ...BONUS_PRESET_IDS,
] as const;

export type ScreenerSortKey =
  | "liquidity"
  | "fcf"
  | "revenue"
  | "revGrowth"
  | "netMargin"
  | "runway"
  | "dilution"
  | "debtCash"
  | "netCash"
  | "insiderNet"
  | "ticker";

export type ScreenerSortDir = "asc" | "desc";

export type ScreenerCashFlowFilter = "all" | "positive" | "burning";
export type ScreenerInsiderActivityFilter =
  | "all"
  | "net_buying"
  | "any_buys"
  | "net_selling";
export type ScreenerExchangeFilter = "" | "NASDAQ" | "NYSE" | "AMEX";

export interface CustomScreenerFilters {
  q: string;
  verdicts: HealthVerdict[];
  entityClasses: EntityClass[];
  exchange: ScreenerExchangeFilter;
  cashFlow: ScreenerCashFlowFilter;
  runwayMin: number | null;
  runwayMax: number | null;
  liquidityMinM: number | null;
  liquidityMaxM: number | null;
  netCashPositive: boolean;
  dilutionMin: number | null;
  dilutionMax: number | null;
  excludeReverseSplit: boolean;
  debtCashMax: number | null;
  offeringsMax: number | null;
  fcfMinM: number | null;
  revenueMinM: number | null;
  revGrowthMin: number | null;
  netMarginMin: number | null;
  marginTrend: "all" | MarginTrend;
  insiderActivity: ScreenerInsiderActivityFilter;
  minInstitutions: number | null;
  sort: ScreenerSortKey;
  dir: ScreenerSortDir;
  page: number;
  pageSize: number;
}

export const HEALTH_VERDICT_OPTIONS: readonly HealthVerdict[] = [
  "healthy",
  "watch",
  "high_risk",
  "critical",
  "excluded",
] as const;

export const ENTITY_CLASS_OPTIONS: readonly EntityClass[] = [
  "operating",
  "biotech",
  "foreign",
  "reit",
  "financial",
  "spac",
] as const;

export const EXCHANGE_OPTIONS: readonly ScreenerExchangeFilter[] = [
  "",
  "NASDAQ",
  "NYSE",
  "AMEX",
] as const;

export const MARGIN_TREND_OPTIONS: readonly MarginTrend[] = [
  "expanding",
  "stable",
  "compressing",
  "unknown",
] as const;

export const SORT_KEY_OPTIONS: readonly ScreenerSortKey[] = [
  "liquidity",
  "fcf",
  "revenue",
  "revGrowth",
  "netMargin",
  "runway",
  "dilution",
  "debtCash",
  "netCash",
  "insiderNet",
  "ticker",
] as const;

export const DEFAULT_SCREENER_FILTERS: CustomScreenerFilters = {
  q: "",
  verdicts: [],
  entityClasses: [],
  exchange: "",
  cashFlow: "all",
  runwayMin: null,
  runwayMax: null,
  liquidityMinM: null,
  liquidityMaxM: null,
  netCashPositive: false,
  dilutionMin: null,
  dilutionMax: null,
  excludeReverseSplit: false,
  debtCashMax: null,
  offeringsMax: null,
  fcfMinM: null,
  revenueMinM: null,
  revGrowthMin: null,
  netMarginMin: null,
  marginTrend: "all",
  insiderActivity: "all",
  minInstitutions: null,
  sort: "liquidity",
  dir: "desc",
  page: 1,
  pageSize: 50,
};

export const SCREENER_PRESET_FILTERS: Record<
  ScreenerPresetId,
  Partial<CustomScreenerFilters>
> = {
  "small-caps-under-12-months-cash": {
    entityClasses: ["operating", "biotech", "reit", "foreign"],
    cashFlow: "burning",
    runwayMax: 12,
    sort: "runway",
    dir: "asc",
  },
  "highest-share-dilution-small-caps": {
    dilutionMin: 5,
    excludeReverseSplit: true,
    sort: "dilution",
    dir: "desc",
  },
  "cash-rich-debt-free-small-caps": {
    entityClasses: ["operating", "biotech", "reit", "foreign"],
    cashFlow: "positive",
    netCashPositive: true,
    debtCashMax: 0.35,
    sort: "netCash",
    dir: "desc",
  },
  "recent-insider-buying-small-caps": {
    insiderActivity: "net_buying",
    sort: "insiderNet",
    dir: "desc",
  },
  "positive-free-cash-flow-small-caps": {
    fcfMinM: 0.001,
    sort: "fcf",
    dir: "desc",
  },
  "foreign-adrs-financial-health": {
    entityClasses: ["foreign"],
    sort: "revenue",
    dir: "desc",
  },
  "high-growth-profitable": {
    revGrowthMin: 20,
    fcfMinM: 0.001,
    dilutionMax: 5,
    excludeReverseSplit: true,
    sort: "revGrowth",
    dir: "desc",
  },
  "share-buyback-leaders": {
    dilutionMax: -1,
    excludeReverseSplit: true,
    fcfMinM: 0.001,
    sort: "dilution",
    dir: "asc",
  },
  "funded-biotech": {
    entityClasses: ["biotech"],
    runwayMin: 18,
    dilutionMax: 15,
    excludeReverseSplit: true,
    sort: "liquidity",
    dir: "desc",
  },
};

export function isScreenerSlug(val: string): val is ScreenerSlug {
  return (SCREENER_SLUGS as readonly string[]).includes(val);
}

export function isScreenerPresetId(val: string): val is ScreenerPresetId {
  return (ALL_PRESET_IDS as readonly string[]).includes(val);
}

export function defaultSortDirForScreener(key: ScreenerSortKey): ScreenerSortDir {
  switch (key) {
    case "runway":
    case "debtCash":
    case "ticker":
      return "asc";
    default:
      return "desc";
  }
}

export function applyScreenerPreset(slug: ScreenerPresetId): CustomScreenerFilters {
  const preset = SCREENER_PRESET_FILTERS[slug];
  return {
    ...DEFAULT_SCREENER_FILTERS,
    ...preset,
    verdicts: [...(preset.verdicts ?? DEFAULT_SCREENER_FILTERS.verdicts)],
    entityClasses: [
      ...(preset.entityClasses ?? DEFAULT_SCREENER_FILTERS.entityClasses),
    ],
    page: 1,
    pageSize: DEFAULT_SCREENER_FILTERS.pageSize,
  };
}

type RawParamSource =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParam(source: RawParamSource, key: string): string | undefined {
  if (source instanceof URLSearchParams) {
    const val = source.get(key);
    return val === null ? undefined : val;
  }
  const val = source[key];
  if (Array.isArray(val)) return val[0];
  return val;
}

function readAllParams(source: RawParamSource, key: string): string[] {
  if (source instanceof URLSearchParams) {
    return source.getAll(key);
  }
  const val = source[key];
  if (Array.isArray(val)) return val;
  return val !== undefined ? [val] : [];
}

function parseFiniteNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function parseBooleanFlag(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const lower = raw.trim().toLowerCase();
  if (lower === "1" || lower === "true" || lower === "yes") return true;
  if (lower === "0" || lower === "false" || lower === "no") return false;
  return undefined;
}

function parseCommaList<T extends string>(
  values: string[],
  allowed: readonly T[],
): T[] {
  const allowedSet = new Set<string>(allowed);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const entry of values) {
    for (const token of entry.split(",")) {
      const clean = token.trim();
      if (allowedSet.has(clean) && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean as T);
      }
    }
  }
  return out;
}

export function parseScreenerSearchParams(
  raw: RawParamSource,
): CustomScreenerFilters {
  const presetRaw = readParam(raw, "preset")?.trim();
  const base: CustomScreenerFilters =
    presetRaw && isScreenerPresetId(presetRaw)
      ? applyScreenerPreset(presetRaw)
      : {
          ...DEFAULT_SCREENER_FILTERS,
          verdicts: [],
          entityClasses: [],
        };

  const qRaw = readParam(raw, "q");
  if (qRaw !== undefined) {
    base.q = qRaw.trim().slice(0, 80);
  }

  const verdictTokens = readAllParams(raw, "verdicts").concat(
    readAllParams(raw, "verdict"),
  );
  if (verdictTokens.length > 0) {
    base.verdicts = parseCommaList(verdictTokens, HEALTH_VERDICT_OPTIONS);
  }

  const classTokens = readAllParams(raw, "entityClasses").concat(
    readAllParams(raw, "type"),
  );
  if (classTokens.length > 0) {
    base.entityClasses = parseCommaList(classTokens, ENTITY_CLASS_OPTIONS);
  }

  const exchangeRaw = readParam(raw, "exchange")?.trim().toUpperCase();
  if (
    exchangeRaw !== undefined &&
    (EXCHANGE_OPTIONS as readonly string[]).includes(exchangeRaw)
  ) {
    base.exchange = exchangeRaw as ScreenerExchangeFilter;
  }

  const cashFlowRaw = readParam(raw, "cashFlow")?.trim();
  if (
    cashFlowRaw === "all" ||
    cashFlowRaw === "positive" ||
    cashFlowRaw === "burning"
  ) {
    base.cashFlow = cashFlowRaw;
  }

  const numericFields: Array<
    [
      keyof Pick<
        CustomScreenerFilters,
        | "runwayMin"
        | "runwayMax"
        | "liquidityMinM"
        | "liquidityMaxM"
        | "dilutionMin"
        | "dilutionMax"
        | "debtCashMax"
        | "offeringsMax"
        | "fcfMinM"
        | "revenueMinM"
        | "revGrowthMin"
        | "netMarginMin"
        | "minInstitutions"
      >,
      string,
    ]
  > = [
    ["runwayMin", "runwayMin"],
    ["runwayMax", "runwayMax"],
    ["liquidityMinM", "liquidityMinM"],
    ["liquidityMaxM", "liquidityMaxM"],
    ["dilutionMin", "dilutionMin"],
    ["dilutionMax", "dilutionMax"],
    ["debtCashMax", "debtCashMax"],
    ["offeringsMax", "offeringsMax"],
    ["fcfMinM", "fcfMinM"],
    ["revenueMinM", "revenueMinM"],
    ["revGrowthMin", "revGrowthMin"],
    ["netMarginMin", "netMarginMin"],
    ["minInstitutions", "minInstitutions"],
  ];

  for (const [field, paramName] of numericFields) {
    const rawVal = readParam(raw, paramName);
    if (rawVal !== undefined) {
      base[field] = parseFiniteNumber(rawVal);
    }
  }

  const netCashFlag = parseBooleanFlag(readParam(raw, "netCashPositive"));
  if (netCashFlag !== undefined) {
    base.netCashPositive = netCashFlag;
  }

  const reverseSplitFlag = parseBooleanFlag(
    readParam(raw, "excludeReverseSplit"),
  );
  if (reverseSplitFlag !== undefined) {
    base.excludeReverseSplit = reverseSplitFlag;
  }

  const marginTrendRaw = readParam(raw, "marginTrend")?.trim();
  if (
    marginTrendRaw === "all" ||
    (marginTrendRaw &&
      (MARGIN_TREND_OPTIONS as readonly string[]).includes(marginTrendRaw))
  ) {
    base.marginTrend = marginTrendRaw as "all" | MarginTrend;
  }

  const insiderRaw = readParam(raw, "insiderActivity")?.trim();
  if (
    insiderRaw === "all" ||
    insiderRaw === "net_buying" ||
    insiderRaw === "any_buys" ||
    insiderRaw === "net_selling"
  ) {
    base.insiderActivity = insiderRaw;
  }

  const sortRaw = readParam(raw, "sort")?.trim();
  if (sortRaw && (SORT_KEY_OPTIONS as readonly string[]).includes(sortRaw)) {
    base.sort = sortRaw as ScreenerSortKey;
  }

  const dirRaw = readParam(raw, "dir")?.trim().toLowerCase();
  if (dirRaw === "asc" || dirRaw === "desc") {
    base.dir = dirRaw;
  }

  const pageRaw = parseFiniteNumber(readParam(raw, "page"));
  if (pageRaw !== null) {
    base.page = Math.max(1, Math.floor(pageRaw));
  }

  const pageSizeRaw = parseFiniteNumber(readParam(raw, "pageSize"));
  if (pageSizeRaw !== null) {
    base.pageSize = Math.min(100, Math.max(10, Math.floor(pageSizeRaw)));
  }

  return base;
}

export function serializeScreenerSearchParams(
  filters: CustomScreenerFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  const q = filters.q.trim();
  if (q) params.set("q", q);
  if (filters.verdicts.length > 0) {
    params.set("verdicts", filters.verdicts.join(","));
  }
  if (filters.entityClasses.length > 0) {
    params.set("entityClasses", filters.entityClasses.join(","));
  }
  if (filters.exchange) params.set("exchange", filters.exchange);
  if (filters.cashFlow !== "all") params.set("cashFlow", filters.cashFlow);
  if (filters.runwayMin !== null) params.set("runwayMin", String(filters.runwayMin));
  if (filters.runwayMax !== null) params.set("runwayMax", String(filters.runwayMax));
  if (filters.liquidityMinM !== null) {
    params.set("liquidityMinM", String(filters.liquidityMinM));
  }
  if (filters.liquidityMaxM !== null) {
    params.set("liquidityMaxM", String(filters.liquidityMaxM));
  }
  if (filters.netCashPositive) params.set("netCashPositive", "1");
  if (filters.dilutionMin !== null) {
    params.set("dilutionMin", String(filters.dilutionMin));
  }
  if (filters.dilutionMax !== null) {
    params.set("dilutionMax", String(filters.dilutionMax));
  }
  if (filters.excludeReverseSplit) params.set("excludeReverseSplit", "1");
  if (filters.debtCashMax !== null) {
    params.set("debtCashMax", String(filters.debtCashMax));
  }
  if (filters.offeringsMax !== null) {
    params.set("offeringsMax", String(filters.offeringsMax));
  }
  if (filters.fcfMinM !== null) params.set("fcfMinM", String(filters.fcfMinM));
  if (filters.revenueMinM !== null) {
    params.set("revenueMinM", String(filters.revenueMinM));
  }
  if (filters.revGrowthMin !== null) {
    params.set("revGrowthMin", String(filters.revGrowthMin));
  }
  if (filters.netMarginMin !== null) {
    params.set("netMarginMin", String(filters.netMarginMin));
  }
  if (filters.marginTrend !== "all") {
    params.set("marginTrend", filters.marginTrend);
  }
  if (filters.insiderActivity !== "all") {
    params.set("insiderActivity", filters.insiderActivity);
  }
  if (filters.minInstitutions !== null) {
    params.set("minInstitutions", String(filters.minInstitutions));
  }
  if (filters.sort !== DEFAULT_SCREENER_FILTERS.sort) {
    params.set("sort", filters.sort);
  }
  if (filters.dir !== DEFAULT_SCREENER_FILTERS.dir) {
    params.set("dir", filters.dir);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize !== DEFAULT_SCREENER_FILTERS.pageSize) {
    params.set("pageSize", String(filters.pageSize));
  }
  return params;
}

export function countActiveScreenerFilters(
  filters: CustomScreenerFilters,
): number {
  let count = 0;
  if (filters.q.trim()) count++;
  if (filters.verdicts.length > 0) count++;
  if (filters.entityClasses.length > 0) count++;
  if (filters.exchange) count++;
  if (filters.cashFlow !== "all") count++;
  if (filters.runwayMin !== null) count++;
  if (filters.runwayMax !== null) count++;
  if (filters.liquidityMinM !== null) count++;
  if (filters.liquidityMaxM !== null) count++;
  if (filters.netCashPositive) count++;
  if (filters.dilutionMin !== null) count++;
  if (filters.dilutionMax !== null) count++;
  if (filters.excludeReverseSplit) count++;
  if (filters.debtCashMax !== null) count++;
  if (filters.offeringsMax !== null) count++;
  if (filters.fcfMinM !== null) count++;
  if (filters.revenueMinM !== null) count++;
  if (filters.revGrowthMin !== null) count++;
  if (filters.netMarginMin !== null) count++;
  if (filters.marginTrend !== "all") count++;
  if (filters.insiderActivity !== "all") count++;
  if (filters.minInstitutions !== null) count++;
  return count;
}

export function countAdvancedScreenerFilters(
  filters: CustomScreenerFilters,
): number {
  let count = 0;
  if (filters.exchange) count++;
  if (filters.runwayMin !== null) count++;
  if (filters.runwayMax !== null) count++;
  if (filters.liquidityMinM !== null) count++;
  if (filters.liquidityMaxM !== null) count++;
  if (filters.netCashPositive) count++;
  if (filters.dilutionMin !== null) count++;
  if (filters.dilutionMax !== null) count++;
  if (filters.excludeReverseSplit) count++;
  if (filters.debtCashMax !== null) count++;
  if (filters.offeringsMax !== null) count++;
  if (filters.fcfMinM !== null) count++;
  if (filters.revenueMinM !== null) count++;
  if (filters.revGrowthMin !== null) count++;
  if (filters.netMarginMin !== null) count++;
  if (filters.marginTrend !== "all") count++;
  if (filters.insiderActivity !== "all") count++;
  if (filters.minInstitutions !== null) count++;
  return count;
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

export function detectMatchingPreset(
  filters: CustomScreenerFilters,
): ScreenerPresetId | null {
  for (const slug of ALL_PRESET_IDS) {
    const preset = applyScreenerPreset(slug);
    if (
      filters.q.trim() === preset.q &&
      sameStringSet(filters.verdicts, preset.verdicts) &&
      sameStringSet(filters.entityClasses, preset.entityClasses) &&
      filters.exchange === preset.exchange &&
      filters.cashFlow === preset.cashFlow &&
      filters.runwayMin === preset.runwayMin &&
      filters.runwayMax === preset.runwayMax &&
      filters.liquidityMinM === preset.liquidityMinM &&
      filters.liquidityMaxM === preset.liquidityMaxM &&
      filters.netCashPositive === preset.netCashPositive &&
      filters.dilutionMin === preset.dilutionMin &&
      filters.dilutionMax === preset.dilutionMax &&
      filters.excludeReverseSplit === preset.excludeReverseSplit &&
      filters.debtCashMax === preset.debtCashMax &&
      filters.offeringsMax === preset.offeringsMax &&
      filters.fcfMinM === preset.fcfMinM &&
      filters.revenueMinM === preset.revenueMinM &&
      filters.revGrowthMin === preset.revGrowthMin &&
      filters.netMarginMin === preset.netMarginMin &&
      filters.marginTrend === preset.marginTrend &&
      filters.insiderActivity === preset.insiderActivity &&
      filters.minInstitutions === preset.minInstitutions &&
      filters.sort === preset.sort &&
      filters.dir === preset.dir
    ) {
      return slug;
    }
  }
  return null;
}
