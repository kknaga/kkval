export type FrecencyKind = "stock" | "compare";

export const FRECENCY_STORAGE_KEY = "kkval:frecency:v1";
export const FRECENCY_HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;
export const FRECENCY_VISIT_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_FRECENCY_ENTRIES = 24;
const MAX_FRECENCY_SCORE = 50;

export interface FrecencyEntry {
  key: string;
  kind: FrecencyKind;
  href: string;
  label: string;
  sublabel?: string;
  score: number;
  visits: number;
  lastVisitAt: number;
}

export interface FrecencyStore {
  version: 1;
  entries: FrecencyEntry[];
}

function emptyStore(): FrecencyStore {
  return { version: 1, entries: [] };
}

function isValidKind(v: unknown): v is FrecencyKind {
  return v === "stock" || v === "compare";
}

function isSafeRelativeHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

export function decayFrecencyScore(
  score: number,
  lastVisitAt: number,
  now: number,
): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  const elapsed = Math.max(0, now - lastVisitAt);
  if (elapsed === 0) return score;
  const decayed = score * Math.pow(2, -elapsed / FRECENCY_HALF_LIFE_MS);
  return decayed < 1e-3 ? 0 : decayed;
}

export function parseFrecencyStore(raw: string | null): FrecencyStore {
  if (!raw) return emptyStore();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.entries)) {
      return emptyStore();
    }
    const entries: FrecencyEntry[] = [];
    for (const item of parsed.entries) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.key !== "string" ||
        !r.key ||
        !isValidKind(r.kind) ||
        typeof r.href !== "string" ||
        !isSafeRelativeHref(r.href) ||
        typeof r.label !== "string" ||
        !r.label
      ) {
        continue;
      }
      const score =
        typeof r.score === "number" && Number.isFinite(r.score) && r.score > 0
          ? Math.min(MAX_FRECENCY_SCORE, r.score)
          : 0;
      const visits =
        typeof r.visits === "number" && Number.isFinite(r.visits) && r.visits >= 0
          ? Math.floor(r.visits)
          : 0;
      const lastVisitAt =
        typeof r.lastVisitAt === "number" &&
        Number.isFinite(r.lastVisitAt) &&
        r.lastVisitAt > 0
          ? r.lastVisitAt
          : 0;
      if (score <= 0 || lastVisitAt <= 0) continue;
      entries.push({
        key: r.key,
        kind: r.kind,
        href: r.href,
        label: r.label,
        ...(typeof r.sublabel === "string" && r.sublabel
          ? { sublabel: r.sublabel }
          : {}),
        score,
        visits,
        lastVisitAt,
      });
    }
    return { version: 1, entries: entries.slice(0, MAX_FRECENCY_ENTRIES) };
  } catch {
    return emptyStore();
  }
}

export function recordFrecencyVisitInStore(
  store: FrecencyStore,
  visit: {
    kind: FrecencyKind;
    href: string;
    label: string;
    sublabel?: string;
  },
  now = Date.now(),
): FrecencyStore {
  if (!isSafeRelativeHref(visit.href) || !visit.label.trim()) return store;
  const key = `${visit.kind}:${visit.href}`;
  const cleanLabel = visit.label.trim().slice(0, 120);
  const cleanSub = visit.sublabel?.trim().slice(0, 48) || undefined;

  const existingIdx = store.entries.findIndex((e) => e.key === key);
  const nextEntries = store.entries.map((e) => ({ ...e }));

  if (existingIdx >= 0) {
    const existing = nextEntries[existingIdx]!;
    const withinCooldown =
      now - existing.lastVisitAt < FRECENCY_VISIT_COOLDOWN_MS;
    const decayed = decayFrecencyScore(
      existing.score,
      existing.lastVisitAt,
      now,
    );
    nextEntries[existingIdx] = {
      ...existing,
      label: cleanLabel,
      ...(cleanSub ? { sublabel: cleanSub } : { sublabel: undefined }),
      score: withinCooldown
        ? Math.max(decayed, existing.score)
        : Math.min(MAX_FRECENCY_SCORE, decayed + 1),
      visits: withinCooldown ? existing.visits : existing.visits + 1,
      lastVisitAt: withinCooldown ? existing.lastVisitAt : now,
    };
  } else {
    nextEntries.push({
      key,
      kind: visit.kind,
      href: visit.href,
      label: cleanLabel,
      ...(cleanSub ? { sublabel: cleanSub } : {}),
      score: 1,
      visits: 1,
      lastVisitAt: now,
    });
  }

  nextEntries.sort((a, b) => {
    const scoreDiff =
      decayFrecencyScore(b.score, b.lastVisitAt, now) -
      decayFrecencyScore(a.score, a.lastVisitAt, now);
    if (Math.abs(scoreDiff) > 1e-4) return scoreDiff;
    return b.lastVisitAt - a.lastVisitAt;
  });

  return {
    version: 1,
    entries: nextEntries
      .filter((e) => decayFrecencyScore(e.score, e.lastVisitAt, now) > 0)
      .slice(0, MAX_FRECENCY_ENTRIES),
  };
}

export function getTopFrecencyEntries(
  store: FrecencyStore,
  limit = 6,
  now = Date.now(),
): FrecencyEntry[] {
  if (limit <= 0) return [];
  return store.entries
    .map((e) => ({
      entry: e,
      effective: decayFrecencyScore(e.score, e.lastVisitAt, now),
    }))
    .filter((item) => item.effective > 0.05)
    .sort((a, b) => {
      if (Math.abs(b.effective - a.effective) > 1e-4) {
        return b.effective - a.effective;
      }
      return b.entry.lastVisitAt - a.entry.lastVisitAt;
    })
    .slice(0, limit)
    .map((item) => item.entry);
}

export function readFrecencyStore(): FrecencyStore {
  if (typeof window === "undefined") return emptyStore();
  try {
    return parseFrecencyStore(window.localStorage.getItem(FRECENCY_STORAGE_KEY));
  } catch {
    return emptyStore();
  }
}

export function readTopFrecencyEntries(limit = 6): FrecencyEntry[] {
  return getTopFrecencyEntries(readFrecencyStore(), limit);
}

export function recordFrecencyVisit(visit: {
  kind: FrecencyKind;
  href: string;
  label: string;
  sublabel?: string;
}): void {
  if (typeof window === "undefined") return;
  try {
    const next = recordFrecencyVisitInStore(readFrecencyStore(), visit);
    window.localStorage.setItem(FRECENCY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearFrecencyHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(FRECENCY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
