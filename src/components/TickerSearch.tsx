"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Search } from "lucide-react";
import { cleanCompanyName } from "@/lib/format-stake-pct";
import {
  clearFrecencyHistory,
  readTopFrecencyEntries,
  recordFrecencyVisit,
  type FrecencyEntry,
} from "@/lib/frecency";
import { localizePath } from "@/lib/i18n/locales";

interface SearchHit {
  ticker: string;
  name: string;
  exchange: string | null;
}

interface TickerSearchProps {
  locale: string;
  placeholder: string;
  buttonLabel: string;
  compact?: boolean;
  autoFocus?: boolean;
  onNavigate?: () => void;
}

const RECENT_COPY: Record<string, { recent: string; clear: string }> = {
  en: { recent: "Recent", clear: "Clear" },
  es: { recent: "Recientes", clear: "Limpiar" },
  ko: { recent: "최근 조회", clear: "지우기" },
  pt: { recent: "Recentes", clear: "Limpar" },
  ja: { recent: "最近", clear: "クリア" },
  "zh-tw": { recent: "最近瀏覽", clear: "清除" },
  de: { recent: "Zuletzt", clear: "Löschen" },
};

export function TickerSearch({
  locale,
  placeholder,
  buttonLabel,
  compact = false,
  autoFocus = false,
  onNavigate,
}: TickerSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [recent, setRecent] = useState<FrecencyEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const recentLabels = RECENT_COPY[locale] ?? RECENT_COPY.en!;

  useEffect(() => {
    if (autoFocus) {
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [autoFocus]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;

    const controller = new AbortController();
    const handle = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as { results?: SearchHit[] };
        if (controller.signal.aborted) return;
        setHits(json.results ?? []);
        setOpen((json.results ?? []).length > 0);
        setActiveIdx(-1);
      } catch {
        // Ignore network abort
      }
    }, 140);

    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function onDocPointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, []);

  function navigateToTicker(ticker: string, name?: string) {
    const clean = ticker.toUpperCase();
    recordFrecencyVisit({
      kind: "stock",
      href: `/stock/${clean}`,
      label: name ? cleanCompanyName(name) || name : clean,
      sublabel: clean,
    });
    setOpen(false);
    setQuery("");
    onNavigate?.();
    router.push(localizePath(`/stock/${clean}`, locale));
  }

  function handleFocus() {
    if (query.trim()) {
      if (hits.length > 0) setOpen(true);
      return;
    }
    const top = readTopFrecencyEntries(5);
    setRecent(top);
    if (top.length > 0) {
      setOpen(true);
      setActiveIdx(-1);
    }
  }

  const showingRecent = !query.trim() && open && recent.length > 0;
  const showingHits = Boolean(query.trim()) && open && hits.length > 0;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (showingRecent && activeIdx >= 0 && recent[activeIdx]) {
      const entry = recent[activeIdx];
      setOpen(false);
      setQuery("");
      onNavigate?.();
      router.push(localizePath(entry.href, locale));
      return;
    }
    if (activeIdx >= 0 && hits[activeIdx]) {
      navigateToTicker(hits[activeIdx].ticker, hits[activeIdx].name);
      return;
    }
    const clean = query.trim().toUpperCase();
    if (!clean) return;
    if (hits.length > 0 && clean.length > 5) {
      navigateToTicker(hits[0].ticker, hits[0].name);
      return;
    }
    navigateToTicker(clean.split(/\s+/)[0]);
  }

  const webMcpFormAttrs = {
    toolname: "search_kkval_stock",
    tooldescription:
      "Search U.S. public companies by ticker symbol or name to inspect cash runway, share dilution, and filings.",
  } as Record<string, string>;
  const webMcpInputAttrs = {
    toolparamdescription: "Stock ticker symbol (e.g. AAPL, RGTI) or company name.",
  } as Record<string, string>;

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={onSubmit}
        className="flex w-full items-center gap-2"
        {...webMcpFormAttrs}
      >
        <div className="relative flex-1">
          {compact ? (
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-brass"
            >
              $
            </span>
          )}
          <input
            ref={inputRef}
            name="q"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (!val.trim()) {
                setHits([]);
                const top = readTopFrecencyEntries(5);
                setRecent(top);
                setOpen(top.length > 0);
                setActiveIdx(-1);
              }
            }}
            onFocus={handleFocus}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              const listLen = showingRecent
                ? recent.length
                : showingHits
                  ? hits.length
                  : 0;
              if (!open || listLen === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(listLen - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(-1, i - 1));
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className={`w-full border bg-surface text-ink placeholder:text-muted/80 focus:border-bull focus:outline-none ${
              compact
                ? "h-11 rounded-md border-rule pl-8 pr-3 text-base md:h-9 md:text-xs"
                : "h-13 rounded-md border-rule-strong/75 pl-9 pr-4 text-base shadow-[0_2px_0_0_var(--border-subtle)] sm:text-sm"
            }`}
            {...webMcpInputAttrs}
          />
        </div>
        {!compact && (
          <button
            type="submit"
            className="inline-flex h-13 shrink-0 cursor-pointer items-center justify-center rounded-md border border-brass-line/50 bg-board px-5 font-mono text-xs font-semibold tracking-[0.1em] uppercase text-board-ink shadow-[0_2px_0_0_var(--border-strong)] transition-colors hover:bg-bull sm:px-6"
          >
            {buttonLabel}
          </button>
        )}
      </form>

      {showingRecent && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 rounded-md border border-rule-strong bg-surface p-1.5 shadow-2xl">
          <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {recentLabels.recent}
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                clearFrecencyHistory();
                setRecent([]);
                setOpen(false);
              }}
              className="cursor-pointer font-mono text-[10px] font-medium text-muted hover:text-ink"
            >
              {recentLabels.clear}
            </button>
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto">
            {recent.map((entry, idx) => (
              <li key={entry.key}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setOpen(false);
                    setQuery("");
                    onNavigate?.();
                    router.push(localizePath(entry.href, locale));
                  }}
                  className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded px-2.5 py-1.5 text-left text-xs transition-colors ${
                    idx === activeIdx ? "bg-subtle" : "hover:bg-subtle"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {entry.sublabel && (
                      <span className="shrink-0 rounded border border-brass-line/40 bg-board px-1.5 py-0.5 font-mono text-[11px] font-bold text-board-ink">
                        {entry.sublabel}
                      </span>
                    )}
                    <span className="truncate font-medium text-ink">
                      {entry.label}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showingHits && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-md border border-rule-strong bg-surface p-1.5 shadow-2xl"
        >
          {hits.map((h, idx) => (
            <li key={h.ticker}>
              <button
                type="button"
                onClick={() => navigateToTicker(h.ticker, h.name)}
                className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded px-3 py-2 text-left text-sm transition-colors ${
                  idx === activeIdx ? "bg-subtle" : "hover:bg-subtle"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="shrink-0 rounded border border-brass-line/40 bg-board px-2 py-0.5 font-mono text-xs font-bold text-board-ink">
                    {h.ticker}
                  </span>
                  <span className="truncate font-medium text-ink">
                    {cleanCompanyName(h.name) || h.name}
                  </span>
                </div>
                {h.exchange && (
                  <span className="shrink-0 font-mono text-[11px] font-medium uppercase text-muted">
                    {h.exchange}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
