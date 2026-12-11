"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const STORAGE_KEY = "kkval:watchlist:v1";
const WATCHLIST_EVENT = "kkval-watchlist-change";
const MAX_WATCHLIST_SIZE = 100;
const SSR_SENTINEL = "__ssr__";

function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase();
}

function parseRawWatchlist(raw: string): string[] {
  if (!raw || raw === SSR_SENTINEL) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map(normalizeTicker)
      .filter((t) => /^[A-Z0-9.-]{1,12}$/.test(t))
      .slice(0, MAX_WATCHLIST_SIZE);
  } catch {
    return [];
  }
}

export function readWatchlist(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return parseRawWatchlist(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function writeWatchlist(tickers: string[]): string[] {
  const unique = Array.from(
    new Set(
      tickers.map(normalizeTicker).filter((t) => /^[A-Z0-9.-]{1,12}$/.test(t)),
    ),
  ).slice(0, MAX_WATCHLIST_SIZE);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
      window.dispatchEvent(new Event(WATCHLIST_EVENT));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return unique;
}

export function toggleWatchlistTicker(ticker: string): string[] {
  const target = normalizeTicker(ticker);
  if (!target) return readWatchlist();
  const current = readWatchlist();
  const exists = current.includes(target);
  const next = exists
    ? current.filter((t) => t !== target)
    : [target, ...current];
  return writeWatchlist(next);
}

export function removeWatchlistTicker(ticker: string): string[] {
  const target = normalizeTicker(ticker);
  return writeWatchlist(readWatchlist().filter((t) => t !== target));
}

function subscribeWatchlist(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onStoreChange();
  };
  window.addEventListener(WATCHLIST_EVENT, onStoreChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WATCHLIST_EVENT, onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function getWatchlistSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return SSR_SENTINEL;
}

export function useWatchlist() {
  const raw = useSyncExternalStore(
    subscribeWatchlist,
    getWatchlistSnapshot,
    getServerSnapshot,
  );
  const ready = raw !== SSR_SENTINEL;
  const tickers = useMemo(() => parseRawWatchlist(raw), [raw]);

  const isWatched = useCallback(
    (ticker: string) => tickers.includes(normalizeTicker(ticker)),
    [tickers],
  );

  const toggle = useCallback((ticker: string) => {
    toggleWatchlistTicker(ticker);
  }, []);

  const remove = useCallback((ticker: string) => {
    removeWatchlistTicker(ticker);
  }, []);

  return { tickers, ready, isWatched, toggle, remove };
}
