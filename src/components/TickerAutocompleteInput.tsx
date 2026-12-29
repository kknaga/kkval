"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { cleanCompanyName } from "@/lib/format-stake-pct";

interface SearchHit {
  ticker: string;
  name: string;
  exchange: string | null;
}

interface TickerAutocompleteInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectTicker?: (ticker: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  excludeTickers?: string[];
  compact?: boolean;
  clearLabel?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function TickerAutocompleteInput({
  id,
  name,
  value,
  onChange,
  onSelectTicker,
  placeholder,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid = false,
  excludeTickers = [],
  compact = false,
  clearLabel = "Clear",
  inputRef,
}: TickerAutocompleteInputProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextFetchRef = useRef(false);

  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const excludedSet = useMemo(
    () => new Set(excludeTickers.map((t) => t.trim().toUpperCase()).filter(Boolean)),
    [excludeTickers],
  );

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const q = value.trim();
    if (!q) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as { results?: SearchHit[] };
        if (controller.signal.aborted) return;
        const nextHits = json.results ?? [];
        setHits(nextHits);
        setOpen(nextHits.length > 0);
        setActiveIdx(-1);
      } catch {
        // Ignore aborted search fetches
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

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

  function selectHit(ticker: string) {
    const clean = ticker.toUpperCase();
    skipNextFetchRef.current = true;
    setOpen(false);
    setHits([]);
    setActiveIdx(-1);
    onChange(clean);
    onSelectTicker?.(clean);
  }

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && hits.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIdx >= 0 && hits[activeIdx]
              ? `${listboxId}-${activeIdx}`
              : undefined
          }
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid || undefined}
          inputMode="search"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            const next = e.target.value.toUpperCase();
            onChange(next);
            if (!next.trim()) {
              setHits([]);
              setOpen(false);
              setActiveIdx(-1);
            }
          }}
          onFocus={() => {
            if (hits.length > 0) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (!open || hits.length === 0) return;

            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIdx((i) => Math.min(hits.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) => Math.max(-1, i - 1));
            } else if (e.key === "Enter" && activeIdx >= 0 && hits[activeIdx]) {
              const chosen = hits[activeIdx];
              if (!excludedSet.has(chosen.ticker.toUpperCase())) {
                e.preventDefault();
                selectHit(chosen.ticker);
              }
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className={`w-full rounded-md border bg-page font-mono uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:text-muted/80 focus:border-bull focus:bg-surface focus:outline-none ${
            ariaInvalid ? "border-bear" : "border-rule"
          } ${
            compact
              ? "h-11 pl-3 pr-8 text-base sm:h-8 sm:pl-2.5 sm:pr-7 sm:text-xs"
              : "h-11 pl-3 pr-9 text-base sm:text-sm"
          }`}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              skipNextFetchRef.current = true;
              onChange("");
              setHits([]);
              setOpen(false);
              setActiveIdx(-1);
            }}
            aria-label={clearLabel}
            className="absolute right-1 inline-flex h-8 w-8 items-center justify-center rounded text-muted transition-colors hover:text-ink sm:h-7 sm:w-7"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && hits.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 min-w-56 overflow-y-auto rounded-md border border-rule-strong bg-surface p-1.5 shadow-2xl"
        >
          {hits.map((hit, idx) => {
            const isExcluded = excludedSet.has(hit.ticker.toUpperCase());
            return (
              <li
                key={hit.ticker}
                id={`${listboxId}-${idx}`}
                role="option"
                aria-selected={idx === activeIdx}
                aria-disabled={isExcluded || undefined}
              >
                <button
                  type="button"
                  disabled={isExcluded}
                  onMouseDown={(e) => {
                    // Prevent input blur before click finishes
                    e.preventDefault();
                  }}
                  onClick={() => {
                    if (!isExcluded) selectHit(hit.ticker);
                  }}
                  className={`flex min-h-10 w-full items-center justify-between gap-2.5 rounded px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isExcluded
                      ? "cursor-not-allowed opacity-45"
                      : idx === activeIdx
                        ? "bg-subtle"
                        : "hover:bg-subtle"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded border border-brass-line/40 bg-board px-1.5 py-0.5 font-mono text-[11px] font-bold text-board-ink">
                      {hit.ticker}
                    </span>
                    <span className="truncate font-medium text-ink">
                      {cleanCompanyName(hit.name) || hit.name}
                    </span>
                  </div>
                  {hit.exchange && (
                    <span className="shrink-0 font-mono text-[10px] font-medium uppercase text-muted">
                      {hit.exchange}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
