"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Check,
  ChevronDown,
  Link2,
  PanelLeftClose,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

const sidebarStorageListeners = new Map<string, Set<() => void>>();

function subscribeSidebarStorage(storageKey: string, listener: () => void) {
  let set = sidebarStorageListeners.get(storageKey);
  if (!set) {
    set = new Set();
    sidebarStorageListeners.set(storageKey, set);
  }
  set.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    set?.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readSidebarCollapsed(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(storageKey: string, nextCollapsed: boolean) {
  try {
    if (nextCollapsed) window.localStorage.setItem(storageKey, "1");
    else window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore private-mode storage errors
  }
  const set = sidebarStorageListeners.get(storageKey);
  if (set) {
    for (const fn of set) fn();
  }
}

export function useFinderSidebarLayout({ storageKey }: { storageKey: string }) {
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      subscribeSidebarStorage(storageKey, onStoreChange),
    [storageKey],
  );
  const getSnapshot = useCallback(
    () => readSidebarCollapsed(storageKey),
    [storageKey],
  );
  const isDesktopCollapsed = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => false,
  );

  const toggleDesktopSidebar = useCallback(() => {
    writeSidebarCollapsed(storageKey, !readSidebarCollapsed(storageKey));
  }, [storageKey]);

  const collapseDesktopSidebar = useCallback(() => {
    writeSidebarCollapsed(storageKey, true);
  }, [storageKey]);

  return {
    isDesktopCollapsed,
    toggleDesktopSidebar,
    collapseDesktopSidebar,
  };
}

export function FinderWorkspace({
  isDesktopCollapsed,
  children,
}: {
  isDesktopCollapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`grid grid-cols-1 items-start gap-5 ${
        isDesktopCollapsed ? "" : "lg:grid-cols-[300px_minmax(0,1fr)]"
      }`}
    >
      {children}
    </div>
  );
}

export function FinderDesktopSidebar({
  isCollapsed,
  ariaLabel,
  header,
  children,
}: {
  isCollapsed: boolean;
  ariaLabel: string;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  if (isCollapsed) return null;
  return (
    <aside
      aria-label={ariaLabel}
      className="hidden min-w-0 flex-col overflow-hidden rounded-md border border-rule bg-surface lg:sticky lg:top-[76px] lg:flex lg:h-[calc(100dvh-88px)]"
    >
      <div className="shrink-0 border-b border-rule bg-surface px-3 pt-3 pb-2.5">
        {header}
      </div>
      <div className="finder-thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-1 [scrollbar-gutter:stable]">
        {children}
      </div>
    </aside>
  );
}

export function FinderSidebarHeader({
  query,
  onQueryChange,
  onClearQuery,
  searchInputRef,
  searchPlaceholder,
  searchAriaLabel,
  clearLabel,
  activeCount,
  onResetAll,
  resetLabel,
  onCopyUrl,
  copyUrlTitle,
  onCollapse,
  collapseTitle,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  onClearQuery: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  searchPlaceholder: string;
  searchAriaLabel: string;
  clearLabel: string;
  activeCount: number;
  onResetAll: () => void;
  resetLabel: string;
  onCopyUrl: () => void;
  copyUrlTitle: string;
  onCollapse: () => void;
  collapseTitle: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = () => {
    onCopyUrl();
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setCopied(false);
    }, 1500);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          type="search"
          inputMode="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchAriaLabel}
          className="h-9 w-full rounded border border-rule bg-page pr-8 pl-8 text-base text-ink placeholder:text-muted/80 focus:border-bull focus:bg-surface focus:outline-none md:text-xs"
        />
        {query ? (
          <button
            type="button"
            onClick={onClearQuery}
            aria-label={clearLabel}
            className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex h-7 min-w-0 max-w-full cursor-pointer items-center gap-1 truncate rounded border border-bear-border bg-bear-bg px-2 font-mono text-[11px] font-semibold text-bear transition-opacity hover:opacity-90"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {resetLabel} ({activeCount})
            </span>
          </button>
        ) : null}

        <span className="min-w-0 flex-1" aria-hidden="true" />

        <button
          type="button"
          onClick={handleCopy}
          title={copyUrlTitle}
          aria-label={copyUrlTitle}
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border border-rule bg-page text-muted transition-colors hover:border-bull hover:text-bull"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-bull" aria-hidden="true" />
          ) : (
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onCollapse}
          title={collapseTitle}
          aria-label={collapseTitle}
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border border-rule bg-page text-muted transition-colors hover:border-bull hover:text-bull"
        >
          <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function FinderAccordion({
  title,
  open,
  onToggle,
  activeCount = 0,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  activeCount?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-rule py-2.5 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 py-0.5 text-start font-mono text-[11px] font-bold tracking-wider uppercase text-brass transition-colors hover:text-bull"
      >
        <span className="min-w-0 flex-1 break-words">{title}</span>
        {activeCount > 0 ? (
          <span className="tabular-nums inline-flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-full border border-bull-border bg-bull-bg px-1.5 font-mono text-[10px] font-bold text-bull">
            {activeCount}
          </span>
        ) : null}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>
      {open ? <div className="mt-2.5 space-y-3">{children}</div> : null}
    </section>
  );
}

export function FinderRailToggleButton({
  label,
  activeCount = 0,
  isDesktopCollapsed,
  onOpenMobile,
  onExpandDesktop,
}: {
  label: string;
  activeCount?: number;
  isDesktopCollapsed: boolean;
  onOpenMobile: () => void;
  onExpandDesktop: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onOpenMobile}
        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-rule bg-page px-3 text-xs font-semibold text-ink hover:bg-subtle lg:hidden"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
        {activeCount > 0 ? (
          <span className="tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded bg-board px-1.5 font-mono text-[11px] font-bold text-board-ink">
            {activeCount}
          </span>
        ) : null}
      </button>

      {isDesktopCollapsed ? (
        <button
          type="button"
          onClick={onExpandDesktop}
          title={`${label} (\\)`}
          className="hidden h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-rule bg-page px-3 text-xs font-semibold text-ink hover:bg-subtle lg:inline-flex"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
          {activeCount > 0 ? (
            <span className="tabular-nums inline-flex h-4 min-w-4 items-center justify-center rounded bg-board px-1 font-mono text-[10px] font-bold text-board-ink">
              {activeCount}
            </span>
          ) : null}
        </button>
      ) : null}
    </>
  );
}
