import { normalizeLocaleSlug, SUPPORTED_LOCALES } from "./locales";

export const LOCALE_PREF_STORAGE_KEY = "kkval:locale-pref:v1";
export const LOCALE_SCORE_HALF_LIFE_MS = 21 * 24 * 60 * 60 * 1000;
export const PREVIOUS_LOCALE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
export const LOCALE_SESSION_GAP_MS = 30 * 60 * 1000;
export const IN_SESSION_VISIT_THROTTLE_MS = 8 * 1000;
const MAX_SINGLE_SESSION_BONUS = 2.4;
const MAX_LOCALE_SCORE = 12.0;

export interface LocaleUsageRecord {
  score: number;
  sessions: number;
  visits: number;
  explicitPicks: number;
  lastSeenAt: number;
  lastSessionAt: number;
  sessionBonusUsed?: number;
}

export interface LocalePreferenceStore {
  version: 1;
  locales: Record<string, LocaleUsageRecord>;
  previousLocale: string | null;
  previousLocaleAt: number;
}

function createEmptyStore(): LocalePreferenceStore {
  return { version: 1, locales: {}, previousLocale: null, previousLocaleAt: 0 };
}

function primaryLanguage(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
}

function resolveBrowserTag(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/_/g, "-");
  if (!clean) return null;
  const exact = normalizeLocaleSlug(clean);
  if (exact) return exact;
  if (clean.startsWith("zh-tw") || clean.startsWith("zh-hk") || clean.startsWith("zh-mo") || clean.includes("hant")) {
    return normalizeLocaleSlug("zh-tw");
  }
  const primary = primaryLanguage(clean);
  const match = SUPPORTED_LOCALES.find((loc) => primaryLanguage(loc.slug) === primary);
  return match?.slug ?? null;
}

function decayScore(score: number, lastSeenAt: number, now: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  const elapsed = Math.max(0, now - lastSeenAt);
  if (elapsed === 0) return score;
  const decayed = score * Math.pow(2, -elapsed / LOCALE_SCORE_HALF_LIFE_MS);
  return decayed < 1e-4 ? 0 : decayed;
}

export function parseLocalePreferenceStore(raw: string | null): LocalePreferenceStore {
  if (!raw) return createEmptyStore();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return createEmptyStore();
    const locales: Record<string, LocaleUsageRecord> = {};
    if (parsed.locales && typeof parsed.locales === "object" && !Array.isArray(parsed.locales)) {
      for (const [key, val] of Object.entries(parsed.locales as Record<string, unknown>)) {
        const slug = normalizeLocaleSlug(key);
        if (!slug || !val || typeof val !== "object" || Array.isArray(val)) continue;
        const r = val as Record<string, unknown>;
        const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
        locales[slug] = {
          score: Math.min(MAX_LOCALE_SCORE, num(r.score)),
          sessions: Math.floor(num(r.sessions)),
          visits: Math.floor(num(r.visits)),
          explicitPicks: Math.floor(num(r.explicitPicks)),
          lastSeenAt: num(r.lastSeenAt),
          lastSessionAt: num(r.lastSessionAt),
          sessionBonusUsed: num(r.sessionBonusUsed),
        };
      }
    }
    const prevSlug = typeof parsed.previousLocale === "string" ? normalizeLocaleSlug(parsed.previousLocale) : null;
    const prevAt =
      typeof parsed.previousLocaleAt === "number" &&
      Number.isFinite(parsed.previousLocaleAt) &&
      parsed.previousLocaleAt > 0
        ? parsed.previousLocaleAt
        : 0;
    return { version: 1, locales, previousLocale: prevSlug, previousLocaleAt: prevAt };
  } catch {
    return createEmptyStore();
  }
}

export function readLocalePreferenceStore(): LocalePreferenceStore {
  if (typeof window === "undefined") return createEmptyStore();
  try {
    return parseLocalePreferenceStore(window.localStorage.getItem(LOCALE_PREF_STORAGE_KEY));
  } catch {
    return createEmptyStore();
  }
}

function writeLocalePreferenceStore(store: LocalePreferenceStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_PREF_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

export function recordLocaleVisitInStore(
  store: LocalePreferenceStore,
  rawLocale: string,
  now = Date.now(),
): LocalePreferenceStore {
  const slug = normalizeLocaleSlug(rawLocale);
  if (!slug) return store;
  const existing = store.locales[slug];
  const rec: LocaleUsageRecord = existing
    ? { ...existing, score: decayScore(existing.score, existing.lastSeenAt, now) }
    : { score: 0, sessions: 0, visits: 0, explicitPicks: 0, lastSeenAt: now, lastSessionAt: 0, sessionBonusUsed: 0 };
  const isNewSession = rec.lastSessionAt === 0 || now - rec.lastSessionAt >= LOCALE_SESSION_GAP_MS;
  if (isNewSession) {
    rec.score = Math.min(MAX_LOCALE_SCORE, rec.score + 1.65);
    rec.sessions += 1;
    rec.visits += 1;
    rec.lastSessionAt = now;
    rec.lastSeenAt = now;
    rec.sessionBonusUsed = 0;
  } else {
    rec.visits += 1;
    const elapsed = now - (existing?.lastSeenAt ?? 0);
    const used = rec.sessionBonusUsed ?? 0;
    if (elapsed >= IN_SESSION_VISIT_THROTTLE_MS && used < MAX_SINGLE_SESSION_BONUS) {
      const credit = Math.min(0.45, MAX_SINGLE_SESSION_BONUS - used);
      rec.score = Math.min(MAX_LOCALE_SCORE, rec.score + credit);
      rec.sessionBonusUsed = used + credit;
    }
    rec.lastSeenAt = now;
  }
  return { ...store, locales: { ...store.locales, [slug]: rec } };
}

export function recordExplicitLocaleSwitchInStore(
  store: LocalePreferenceStore,
  rawTarget: string,
  rawFrom?: string | null,
  now = Date.now(),
): LocalePreferenceStore {
  const target = normalizeLocaleSlug(rawTarget);
  if (!target) return store;
  const fromCandidate = rawFrom ? normalizeLocaleSlug(rawFrom) : null;
  const fromSlug = fromCandidate && fromCandidate !== target ? fromCandidate : null;

  const locales: Record<string, LocaleUsageRecord> = {};
  for (const [k, v] of Object.entries(store.locales)) {
    locales[k] = { ...v, score: decayScore(v.score, v.lastSeenAt, now) };
  }
  if (fromSlug && !locales[fromSlug]) {
    locales[fromSlug] = { score: 1.0, sessions: 1, visits: 1, explicitPicks: 0, lastSeenAt: now, lastSessionAt: now, sessionBonusUsed: 0 };
  }
  const existing = locales[target];
  const rec: LocaleUsageRecord = existing
    ? { ...existing }
    : { score: 0, sessions: 1, visits: 0, explicitPicks: 0, lastSeenAt: now, lastSessionAt: now, sessionBonusUsed: 0 };
  rec.score = Math.min(MAX_LOCALE_SCORE, Math.max(rec.score + 3.0, 4.0));
  rec.explicitPicks += 1;
  rec.visits += 1;
  rec.lastSeenAt = now;
  locales[target] = rec;

  return {
    version: 1,
    locales,
    previousLocale: fromSlug ?? store.previousLocale,
    previousLocaleAt: fromSlug ? now : store.previousLocaleAt,
  };
}

export function recordLocaleVisit(locale: string): void {
  writeLocalePreferenceStore(recordLocaleVisitInStore(readLocalePreferenceStore(), locale));
}

export function recordExplicitLocaleSwitch(targetLocale: string, fromLocale?: string | null): void {
  writeLocalePreferenceStore(recordExplicitLocaleSwitchInStore(readLocalePreferenceStore(), targetLocale, fromLocale));
}

export function getSmartQuickLocales(
  store: LocalePreferenceStore,
  currentLocale: string,
  options?: { browserLanguages?: readonly string[] | null; now?: number; maxCount?: number },
): string[] {
  const now = options?.now ?? Date.now();
  const maxCount = Math.max(0, options?.maxCount ?? 2);
  if (maxCount === 0) return [];
  const current = normalizeLocaleSlug(currentLocale) ?? currentLocale;
  const currentPrimary = primaryLanguage(current);
  const picks: string[] = [];
  const seen = new Set<string>([current]);

  const add = (candidate: string | null | undefined) => {
    if (!candidate || picks.length >= maxCount) return;
    const slug = normalizeLocaleSlug(candidate);
    if (!slug || seen.has(slug)) return;
    seen.add(slug);
    picks.push(slug);
  };

  if (store.previousLocale && store.previousLocaleAt && now - store.previousLocaleAt <= PREVIOUS_LOCALE_MAX_AGE_MS) {
    add(store.previousLocale);
  }
  if (picks.length < maxCount) {
    const history = Object.entries(store.locales)
      .map(([slug, rec]) => ({ slug, score: decayScore(rec.score, rec.lastSeenAt, now), lastSeenAt: rec.lastSeenAt }))
      .filter((item) => item.score > 0.05 && !seen.has(item.slug))
      .sort((a, b) => (Math.abs(b.score - a.score) > 0.05 ? b.score - a.score : b.lastSeenAt - a.lastSeenAt));
    for (const item of history) {
      add(item.slug);
      if (picks.length >= maxCount) break;
    }
  }
  if (picks.length < maxCount && options?.browserLanguages?.length) {
    const seenFamilies = new Set<string>();
    for (const rawLang of options.browserLanguages) {
      const primary = primaryLanguage(rawLang);
      if (!primary || primary === currentPrimary || seenFamilies.has(primary)) continue;
      const resolved = resolveBrowserTag(rawLang);
      if (resolved) {
        seenFamilies.add(primary);
        add(resolved);
      }
      if (picks.length >= maxCount) break;
    }
  }
  return picks;
}

export function getBrowserQuickLocalesKey(currentLocale: string, maxCount = 2): string {
  if (typeof window === "undefined") return "";
  const browserLanguages =
    typeof navigator !== "undefined"
      ? navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : [];
  return getSmartQuickLocales(readLocalePreferenceStore(), currentLocale, {
    browserLanguages,
    now: Date.now(),
    maxCount,
  }).join(",");
}
