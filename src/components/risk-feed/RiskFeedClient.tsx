"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { getLocaleMeta, localizePath } from "@/lib/i18n/locales";
import type { RiskFeedMessages } from "@/lib/risk-feed/messages";
import {
  DEFAULT_RISK_PRESET,
  ENTITY_FILTERS,
  RISK_PRESETS,
  serializeRiskFeedParams,
  VERDICT_FILTERS,
  type EntityFilter,
  type RiskFeedParams,
  type RiskPreset,
  type VerdictFilter,
} from "@/lib/risk-feed/spec";
import type { RiskFeedResponse, RiskFeedRow } from "@/lib/queries/risk-feed";
import { RiskFeedTable } from "@/components/risk-feed/RiskFeedTable";

interface RiskFeedClientProps {
  locale: string;
  messages: RiskFeedMessages;
  initialParams: RiskFeedParams;
  initialData: RiskFeedResponse;
}

export function RiskFeedClient({
  locale,
  messages,
  initialParams,
  initialData,
}: RiskFeedClientProps) {
  const [params, setParams] = useState<RiskFeedParams>(initialParams);
  const [queryInput, setQueryInput] = useState<string>(initialParams.q);
  const [rows, setRows] = useState<RiskFeedRow[]>(initialData.rows);
  const [totalCount, setTotalCount] = useState<number>(initialData.totalCount);
  const [hasMore, setHasMore] = useState<boolean>(initialData.hasMore);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const isFirstRender = useRef(true);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const syncUrl = useCallback(
    (next: RiskFeedParams) => {
      if (typeof window === "undefined") return;
      const base = localizePath("/", locale);
      const qs = serializeRiskFeedParams({ ...next, offset: 0 });
      window.history.replaceState(null, "", `${base}${qs}`);
    },
    [locale],
  );

  const fetchFeed = useCallback(
    async (next: RiskFeedParams, append: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const sp = new URLSearchParams();
        sp.set("preset", next.preset);
        if (next.entity !== "all") sp.set("entity", next.entity);
        if (next.verdict !== "all") sp.set("verdict", next.verdict);
        if (next.q) sp.set("q", next.q);
        sp.set("limit", String(next.limit));
        if (next.offset > 0) sp.set("offset", String(next.offset));

        const res = await fetch(`/api/risk-feed?${sp.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data: RiskFeedResponse = await res.json();
        setRows((prev) => (append ? [...prev, ...data.rows] : data.rows));
        setTotalCount(data.totalCount);
        setHasMore(data.hasMore);
      } catch {
        // Ignore aborted fetches
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  const applyParams = useCallback(
    (patch: Partial<RiskFeedParams>, append = false) => {
      const next: RiskFeedParams = {
        ...params,
        ...patch,
        offset: append ? (patch.offset ?? params.offset) : 0,
      };
      setParams(next);
      if (!append) syncUrl(next);
      fetchFeed(next, append);
    },
    [params, syncUrl, fetchFeed],
  );

  // Debounce text search updates
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const trimmed = queryInput.trim();
    if (trimmed === params.q) return;

    const timer = window.setTimeout(() => {
      applyParams({ q: trimmed });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [queryInput, params.q, applyParams]);

  function handlePresetKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) {
    let targetIdx: number | null = null;
    if (e.key === "ArrowRight") targetIdx = (idx + 1) % RISK_PRESETS.length;
    else if (e.key === "ArrowLeft")
      targetIdx = (idx - 1 + RISK_PRESETS.length) % RISK_PRESETS.length;
    else if (e.key === "Home") targetIdx = 0;
    else if (e.key === "End") targetIdx = RISK_PRESETS.length - 1;

    if (targetIdx !== null) {
      e.preventDefault();
      const targetPreset = RISK_PRESETS[targetIdx];
      tabRefs.current[targetIdx]?.focus();
      applyParams({ preset: targetPreset });
    }
  }

  function handleReset() {
    setQueryInput("");
    applyParams({
      preset: DEFAULT_RISK_PRESET,
      entity: "all",
      verdict: "all",
      q: "",
      offset: 0,
    });
  }

  const hasActiveFilters =
    params.preset !== DEFAULT_RISK_PRESET ||
    params.entity !== "all" ||
    params.verdict !== "all" ||
    params.q.length > 0;

  return (
    <section className="space-y-5">
      {/* Preset tabs */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label={messages.home.heading}
          className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]"
        >
          {RISK_PRESETS.map((presetKey: RiskPreset, idx: number) => {
            const selected = params.preset === presetKey;
            return (
              <button
                key={presetKey}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => applyParams({ preset: presetKey })}
                onKeyDown={(e) => handlePresetKeyDown(e, idx)}
                className={`relative px-3.5 py-2.5 font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? "font-semibold text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {messages.presets[presetKey].label}
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--text-primary)]"
                  />
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          {messages.presets[params.preset].shortDesc}
        </p>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={messages.filters.searchPlaceholder}
              aria-label={messages.filters.searchPlaceholder}
              className="h-9 w-56 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <select
            value={params.entity}
            onChange={(e) =>
              applyParams({ entity: e.target.value as EntityFilter })
            }
            aria-label="Issuer class filter"
            className="h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none cursor-pointer"
          >
            {ENTITY_FILTERS.map((ent) => (
              <option key={ent} value={ent}>
                {messages.entities[ent]}
              </option>
            ))}
          </select>

          <select
            value={params.verdict}
            onChange={(e) =>
              applyParams({ verdict: e.target.value as VerdictFilter })
            }
            aria-label="Verdict filter"
            className="h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none cursor-pointer"
          >
            {VERDICT_FILTERS.map((v) => (
              <option key={v} value={v}>
                {messages.verdictFilters[v]}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{messages.filters.clearFilters}</span>
            </button>
          )}
        </div>

        <div className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          {loading
            ? messages.filters.loading
            : messages.filters.showingCount
                .replace("{shown}", String(rows.length))
                .replace(
                  "{total}",
                  totalCount.toLocaleString(getLocaleMeta(locale).intlCode),
                )}
        </div>
      </div>

      {/* Results table */}
      {rows.length === 0 ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <p className="font-display text-lg text-[var(--text-primary)]">
            {messages.filters.emptyTitle}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            {messages.filters.emptyBody}
          </p>
        </div>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          <RiskFeedTable
            locale={locale}
            rows={rows}
            messages={messages}
            showFilingColumns
          />
        </div>
      )}

      {/* Load more */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => applyParams({ offset: rows.length }, true)}
            className="inline-flex h-10 items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 font-mono text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? messages.filters.loading : messages.filters.loadMore}
          </button>
        </div>
      )}
    </section>
  );
}
