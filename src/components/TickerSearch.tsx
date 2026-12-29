"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cleanCompanyName } from "@/lib/format-stake-pct";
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
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  function navigateToTicker(ticker: string) {
    setOpen(false);
    setQuery("");
    onNavigate?.();
    router.push(localizePath(`/stock/${ticker.toUpperCase()}`, locale));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (activeIdx >= 0 && hits[activeIdx]) {
      navigateToTicker(hits[activeIdx].ticker);
      return;
    }
    const clean = query.trim().toUpperCase();
    if (!clean) return;
    if (hits.length > 0 && clean.length > 5) {
      navigateToTicker(hits[0].ticker);
      return;
    }
    navigateToTicker(clean.split(/\s+/)[0]);
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={onSubmit} className="flex w-full items-center gap-2">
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
                setOpen(false);
              }
            }}
            onFocus={() => hits.length > 0 && setOpen(true)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (!open || hits.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(hits.length - 1, i + 1));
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

      {open && hits.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-md border border-rule-strong bg-surface p-1.5 shadow-2xl"
        >
          {hits.map((h, idx) => (
            <li key={h.ticker}>
              <button
                type="button"
                onClick={() => navigateToTicker(h.ticker)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded px-3 py-2 text-left text-sm transition-colors ${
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
