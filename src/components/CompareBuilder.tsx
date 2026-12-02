"use client";

import {
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Plus, X } from "lucide-react";
import { formatMessage } from "@/lib/i18n/format-message";
import { localizePath } from "@/lib/i18n/locales";
import type { Messages } from "@/lib/i18n/messages/types";
import { canonicalizeCompareTickers, MAX_COMPARE_TICKERS } from "@/lib/seo";
import { TickerAutocompleteInput } from "@/components/TickerAutocompleteInput";

const RECENT_STORAGE_KEY = "kkval_recent_compares";
const RECENT_EVENT = "kkval:recent-compares-change";
const MAX_RECENT_ITEMS = 6;
const TICKER_SHAPE_RE = /^[A-Za-z0-9.-]{1,8}$/;
const EMPTY_RECENT_RAW = "[]";

function subscribeRecent(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(RECENT_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(RECENT_EVENT, handler);
  };
}

function getRecentSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_RECENT_RAW;
  try {
    return window.localStorage.getItem(RECENT_STORAGE_KEY) ?? EMPTY_RECENT_RAW;
  } catch {
    return EMPTY_RECENT_RAW;
  }
}

function getRecentServerSnapshot(): string {
  return EMPTY_RECENT_RAW;
}

function parseRecentRaw(raw: string): string[][] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is string[] =>
          Array.isArray(entry) &&
          entry.length >= 2 &&
          entry.length <= MAX_COMPARE_TICKERS &&
          entry.every((t) => typeof t === "string" && TICKER_SHAPE_RE.test(t)),
      )
      .slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

interface CompareBuilderProps {
  locale: string;
  initialTickers?: string[];
  variant?: "hero" | "compact";
  compareMsg: Messages["compare"];
}

export function CompareBuilder({
  locale,
  initialTickers,
  variant = "hero",
  compareMsg,
}: CompareBuilderProps) {
  const router = useRouter();
  const headingId = useId();
  const errorId = useId();
  const [isPending, startTransition] = useTransition();

  const initialKey = (initialTickers ?? [])
    .slice(0, MAX_COMPARE_TICKERS)
    .map((t) => t.toUpperCase())
    .join(",");

  const [prevInitialKey, setPrevInitialKey] = useState(initialKey);
  const [slots, setSlots] = useState<string[]>(() =>
    initialTickers && initialTickers.length >= 2
      ? initialTickers.slice(0, MAX_COMPARE_TICKERS).map((t) => t.toUpperCase())
      : ["", ""],
  );

  if (prevInitialKey !== initialKey) {
    setPrevInitialKey(initialKey);
    if (initialTickers && initialTickers.length >= 2) {
      setSlots(
        initialTickers.slice(0, MAX_COMPARE_TICKERS).map((t) => t.toUpperCase()),
      );
    }
  }

  const [error, setError] = useState<string | null>(null);
  const [invalidIndex, setInvalidIndex] = useState<number | null>(null);

  const recentRaw = useSyncExternalStore(
    subscribeRecent,
    getRecentSnapshot,
    getRecentServerSnapshot,
  );
  const recentPairs = parseRecentRaw(recentRaw);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  function saveRecent(tickers: string[]) {
    try {
      const key = tickers.join("|");
      const next = [
        tickers,
        ...recentPairs.filter((pair) => pair.join("|") !== key),
      ].slice(0, MAX_RECENT_ITEMS);
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(RECENT_EVENT));
    } catch {
      // Ignore storage write errors
    }
  }

  function clearRecent() {
    try {
      window.localStorage.removeItem(RECENT_STORAGE_KEY);
      window.dispatchEvent(new Event(RECENT_EVENT));
    } catch {
      // Ignore storage errors
    }
  }

  function updateSlot(index: number, value: string) {
    setSlots((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    if (error) {
      setError(null);
      setInvalidIndex(null);
    }
  }

  function addSlot() {
    if (slots.length >= MAX_COMPARE_TICKERS) return;
    setSlots((prev) => [...prev, ""]);
  }

  function removeSlot(index: number) {
    if (slots.length <= 2) return;
    setSlots((prev) => prev.filter((_, i) => i !== index));
    setError(null);
    setInvalidIndex(null);
  }

  function swapFirstTwo() {
    if (slots.length !== 2) return;
    setSlots(([a, b]) => [b, a]);
    setError(null);
    setInvalidIndex(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const cleaned: string[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < slots.length; i++) {
      const raw = slots[i].trim().toUpperCase();
      if (!raw) continue;
      if (!TICKER_SHAPE_RE.test(raw)) {
        setError(compareMsg.errorInvalidTicker);
        setInvalidIndex(i);
        inputRefs.current[i]?.focus();
        return;
      }
      if (seen.has(raw)) {
        setError(compareMsg.errorDuplicate);
        setInvalidIndex(i);
        inputRefs.current[i]?.focus();
        return;
      }
      seen.add(raw);
      cleaned.push(raw);
    }

    if (cleaned.length < 2) {
      const firstEmptyIdx = slots.findIndex((s) => !s.trim());
      const focusIdx = firstEmptyIdx >= 0 ? firstEmptyIdx : 0;
      setError(compareMsg.errorMinTwo);
      setInvalidIndex(focusIdx);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const canonical = canonicalizeCompareTickers(cleaned);
    if (!canonical) {
      setError(compareMsg.errorInvalidTicker);
      setInvalidIndex(0);
      inputRefs.current[0]?.focus();
      return;
    }

    setError(null);
    setInvalidIndex(null);
    saveRecent(canonical.tickers);
    startTransition(() => {
      router.push(localizePath(`/compare/${canonical.slug}`, locale));
    });
  }

  const isCompact = variant === "compact";

  return (
    <section
      aria-labelledby={headingId}
      className={
        isCompact
          ? "rounded-md border border-rule bg-surface p-3.5 sm:p-4"
          : "rounded-md border border-rule-strong/30 bg-surface p-4 shadow-xs sm:p-6"
      }
    >
      <div
        className={
          isCompact
            ? "mb-3 flex flex-wrap items-center justify-between gap-2"
            : "mb-4 space-y-1"
        }
      >
        <h2
          id={headingId}
          className={
            isCompact
              ? "font-mono text-xs font-semibold tracking-wider uppercase text-brass"
              : "font-display text-xl font-bold text-ink sm:text-2xl"
          }
        >
          {isCompact ? compareMsg.editMatchup : compareMsg.builderTitle}
        </h2>
        {!isCompact && (
          <p className="text-xs text-muted sm:text-sm">
            {compareMsg.builderSubtitle}
          </p>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        aria-labelledby={headingId}
        noValidate
        className="space-y-3"
      >
        <div
          className={
            slots.length === 2
              ? "grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-end"
              : "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
          }
        >
          {slots.map((val, idx) => {
            const slotId = `${headingId}-slot-${idx}`;
            const otherTickers = slots.filter((_, i) => i !== idx);
            const label = formatMessage(compareMsg.stockSlotLabel, {
              index: idx + 1,
            });

            return (
              <div key={idx} className="contents">
                {slots.length === 2 && idx === 1 && (
                  <div className="flex justify-center sm:pb-0.5">
                    <button
                      type="button"
                      onClick={swapFirstTwo}
                      aria-label={compareMsg.swapStocks}
                      title={compareMsg.swapStocks}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-rule bg-page text-muted transition-colors hover:border-bull hover:text-bull"
                    >
                      <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={slotId}
                      className="font-mono text-[11px] font-semibold tracking-wider uppercase text-muted"
                    >
                      {label}
                    </label>
                    {slots.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        aria-label={`${compareMsg.removeStock} ${label}`}
                        className="inline-flex h-6 items-center gap-0.5 rounded px-1.5 font-mono text-[10px] font-medium text-muted transition-colors hover:bg-bear-bg hover:text-bear"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>{compareMsg.removeStock}</span>
                      </button>
                    )}
                  </div>
                  <TickerAutocompleteInput
                    id={slotId}
                    name={`stock_${idx + 1}`}
                    value={val}
                    onChange={(nextVal) => updateSlot(idx, nextVal)}
                    placeholder={compareMsg.tickerPlaceholder}
                    ariaDescribedBy={error ? errorId : undefined}
                    ariaInvalid={invalidIndex === idx}
                    excludeTickers={otherTickers}
                    clearLabel={compareMsg.removeStock}
                    inputRef={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex items-center gap-2">
            {slots.length < MAX_COMPARE_TICKERS && (
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-rule bg-page px-3 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:text-bull"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{compareMsg.addStock}</span>
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-brass-line/50 bg-board px-5 font-mono text-xs font-semibold tracking-[0.1em] uppercase text-board-ink shadow-[0_2px_0_0_var(--border-strong)] transition-colors hover:bg-bull disabled:opacity-60 sm:min-h-10"
          >
            {isPending ? compareMsg.comparing : compareMsg.compareButton}
          </button>
        </div>

        {error && (
          <p
            id={errorId}
            role="alert"
            className="rounded border border-bear-border bg-bear-bg px-3 py-2 text-xs font-medium text-bear"
          >
            {error}
          </p>
        )}
      </form>

      {!isCompact && recentPairs.length > 0 && (
        <div className="mt-5 border-t border-rule pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold tracking-wider uppercase text-muted">
              {compareMsg.recentHeading}
            </span>
            <button
              type="button"
              onClick={clearRecent}
              className="cursor-pointer font-mono text-[11px] font-medium text-muted hover:text-ink hover:underline"
            >
              {compareMsg.clearRecent}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentPairs.map((pair) => {
              const slug = pair.join("-vs-");
              return (
                <Link
                  key={slug}
                  href={localizePath(`/compare/${slug}`, locale)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded border border-rule bg-page px-3 py-1 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:bg-bull-bg hover:text-bull"
                >
                  {pair.map((t, i) => (
                    <span key={t} className="inline-flex items-center gap-1.5">
                      {i > 0 && (
                        <span className="text-[10px] uppercase text-brass">
                          vs
                        </span>
                      )}
                      <span>{t}</span>
                    </span>
                  ))}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
