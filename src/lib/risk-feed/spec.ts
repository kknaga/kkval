export const RISK_PRESETS = [
  "dilution_filings",
  "critical_runway",
  "heavy_dilution",
  "biotech_runway",
  "net_cash",
  "buybacks",
] as const;

export type RiskPreset = (typeof RISK_PRESETS)[number];

export const ENTITY_FILTERS = [
  "all",
  "operating",
  "biotech",
  "foreign",
  "reit",
  "financial",
  "spac",
] as const;

export type EntityFilter = (typeof ENTITY_FILTERS)[number];

export const VERDICT_FILTERS = [
  "all",
  "critical",
  "high_risk",
  "watch",
  "healthy",
] as const;

export type VerdictFilter = (typeof VERDICT_FILTERS)[number];

export const DEFAULT_RISK_PRESET: RiskPreset = "dilution_filings";
export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 100;

export interface RiskFeedParams {
  preset: RiskPreset;
  entity: EntityFilter;
  verdict: VerdictFilter;
  q: string;
  limit: number;
  offset: number;
}

const PRESET_SET = new Set<string>(RISK_PRESETS);
const ENTITY_SET = new Set<string>(ENTITY_FILTERS);
const VERDICT_SET = new Set<string>(VERDICT_FILTERS);

export function isRiskPreset(value: string | null | undefined): value is RiskPreset {
  return Boolean(value && PRESET_SET.has(value));
}

export function isEntityFilter(value: string | null | undefined): value is EntityFilter {
  return Boolean(value && ENTITY_SET.has(value));
}

export function isVerdictFilter(value: string | null | undefined): value is VerdictFilter {
  return Boolean(value && VERDICT_SET.has(value));
}

type SearchParamsLike =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParam(params: SearchParamsLike, key: string): string | undefined {
  if (params instanceof URLSearchParams) {
    const v = params.get(key);
    return v ?? undefined;
  }
  const raw = params[key];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

export function parseRiskFeedParams(params: SearchParamsLike): RiskFeedParams {
  const rawPreset = readParam(params, "preset")?.trim();
  const preset: RiskPreset = isRiskPreset(rawPreset)
    ? rawPreset
    : DEFAULT_RISK_PRESET;

  const rawEntity = readParam(params, "entity")?.trim().toLowerCase();
  const entity: EntityFilter = isEntityFilter(rawEntity) ? rawEntity : "all";

  const rawVerdict = readParam(params, "verdict")?.trim().toLowerCase();
  const verdict: VerdictFilter = isVerdictFilter(rawVerdict)
    ? rawVerdict
    : "all";

  const rawQ = readParam(params, "q")?.trim() ?? "";
  const q = rawQ.slice(0, 60);

  const rawLimit = Number(readParam(params, "limit"));
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(MAX_LIMIT, Math.floor(rawLimit))
      : DEFAULT_LIMIT;

  const rawOffset = Number(readParam(params, "offset"));
  const offset =
    Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

  return {
    preset,
    entity,
    verdict,
    q,
    limit,
    offset,
  };
}

export function serializeRiskFeedParams(
  partial: Partial<RiskFeedParams>,
): string {
  const sp = new URLSearchParams();
  if (partial.preset && partial.preset !== DEFAULT_RISK_PRESET) {
    sp.set("preset", partial.preset);
  }
  if (partial.entity && partial.entity !== "all") {
    sp.set("entity", partial.entity);
  }
  if (partial.verdict && partial.verdict !== "all") {
    sp.set("verdict", partial.verdict);
  }
  if (partial.q && partial.q.trim().length > 0) {
    sp.set("q", partial.q.trim());
  }
  if (partial.limit && partial.limit !== DEFAULT_LIMIT) {
    sp.set("limit", String(partial.limit));
  }
  if (partial.offset && partial.offset > 0) {
    sp.set("offset", String(partial.offset));
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}
