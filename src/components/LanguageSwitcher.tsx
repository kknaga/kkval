"use client";

import {
  createElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, Globe } from "lucide-react";
import { CountryFlagIcon } from "@/components/CountryFlagIcon";
import {
  getLocaleMeta,
  localizePath,
  SUPPORTED_LOCALES,
} from "@/lib/i18n/locales";
import {
  getBrowserQuickLocalesKey,
  markExplicitLocaleNavigation,
  recordExplicitLocaleSwitch,
  recordLocaleVisit,
} from "@/lib/i18n/localePreference";

interface LanguageSwitcherProps {
  currentLocale: string;
  label: string;
  fullWidth?: boolean;
}

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== "undefined" &&
    Object.hasOwn(HTMLElement.prototype, "popover")
  );
}

function supportsAnchorArea(): boolean {
  return (
    typeof CSS !== "undefined" && CSS.supports("position-area", "block-end")
  );
}

function supportsBaseSelect(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("appearance", "base-select")
  );
}

export function LanguageSwitcher({
  currentLocale,
  label,
  fullWidth = false,
}: LanguageSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const uid = useId().replace(/:/g, "");
  const popoverId = `kv-lang-popover-${uid}`;
  const opensUp = fullWidth;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const activeLocale = getLocaleMeta(currentLocale);
  const hasBaseSelect = useSyncExternalStore(
    useCallback(() => () => {}, []),
    supportsBaseSelect,
    () => false,
  );

  useEffect(() => {
    recordLocaleVisit(currentLocale);
  }, [currentLocale]);

  const quickSlugsKey = useSyncExternalStore(
    useCallback(() => () => {}, []),
    () => (open ? getBrowserQuickLocalesKey(currentLocale, 2) : ""),
    () => "",
  );
  const quickSlugs = useMemo(
    () => (quickSlugsKey ? quickSlugsKey.split(",") : []),
    [quickSlugsKey],
  );
  const quickSet = useMemo(() => new Set(quickSlugs), [quickSlugs]);
  const quickLocales = useMemo(
    () =>
      quickSlugs
        .map((slug) => SUPPORTED_LOCALES.find((loc) => loc.slug === slug))
        .filter((loc): loc is (typeof SUPPORTED_LOCALES)[number] => Boolean(loc)),
    [quickSlugs],
  );

  const positionFallback = useCallback(() => {
    const triggerEl = triggerRef.current;
    const popoverEl = popoverRef.current;
    if (!triggerEl || !popoverEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const menuRect = popoverEl.getBoundingClientRect();
    if (menuRect.width === 0 || menuRect.height === 0) return;

    const margin = 8;
    const gap = 6;
    const maxLeft = Math.max(margin, window.innerWidth - menuRect.width - margin);
    const left = Math.min(
      Math.max(
        margin,
        opensUp ? triggerRect.left : triggerRect.right - menuRect.width,
      ),
      maxLeft,
    );

    let top = opensUp
      ? triggerRect.top - menuRect.height - gap
      : triggerRect.bottom + gap;
    if (opensUp && top < margin) {
      top = Math.min(window.innerHeight - menuRect.height - margin, triggerRect.bottom + gap);
    } else if (!opensUp && top + menuRect.height > window.innerHeight - margin) {
      top = Math.max(margin, triggerRect.top - menuRect.height - gap);
    }

    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }, [opensUp]);

  const closePopover = useCallback(() => {
    const popoverEl = popoverRef.current;
    if (supportsNativePopover() && popoverEl?.matches(":popover-open")) {
      popoverEl.hidePopover();
      return;
    }
    setFallbackOpen(false);
    setOpen(false);
  }, []);

  useEffect(() => {
    const popoverEl = popoverRef.current;
    if (!popoverEl) return;

    const onToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === "open";
      setOpen(isOpen);
      if (isOpen && !supportsAnchorArea()) {
        requestAnimationFrame(positionFallback);
      }
    };

    popoverEl.addEventListener("toggle", onToggle);
    return () => popoverEl.removeEventListener("toggle", onToggle);
  }, [positionFallback]);

  useEffect(() => {
    if (!open || supportsAnchorArea()) return;
    const update = () => positionFallback();
    window.addEventListener("resize", update, { passive: true });
    window.addEventListener("scroll", update, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, { capture: true });
    };
  }, [open, positionFallback]);

  useEffect(() => {
    if (!fallbackOpen) return;
    const frame = requestAnimationFrame(positionFallback);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        setFallbackOpen(false);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setFallbackOpen(false);
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [fallbackOpen, positionFallback]);

  function handleTriggerClick() {
    if (supportsNativePopover()) return;
    setFallbackOpen((prev) => {
      const next = !prev;
      setOpen(next);
      return next;
    });
  }

  function handleSelectLocale(nextSlug: string) {
    if (nextSlug === activeLocale.slug) return;
    markExplicitLocaleNavigation(nextSlug);
    recordExplicitLocaleSwitch(nextSlug, currentLocale);
    const targetPath = localizePath(pathname, nextSlug);
    const qs = typeof window !== "undefined" ? window.location.search : "";
    router.push(qs ? `${targetPath}${qs}` : targetPath);
  }

  if (hasBaseSelect && !fullWidth) {
    return (
      <div className="relative inline-flex">
        <select
          aria-label={`${label}: ${activeLocale.nativeLabel}`}
          value={activeLocale.slug}
          onChange={(e) => handleSelectLocale(e.target.value)}
          className="kk-lang-select h-8 cursor-pointer rounded-md border border-rule bg-surface px-2.5 text-xs font-medium text-ink whitespace-nowrap transition-colors hover:border-rule-strong hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
        >
          <button type="button" aria-hidden="true">
            {createElement("selectedcontent")}
          </button>
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc.slug} value={loc.slug}>
              <CountryFlagIcon locale={loc.slug} />
              <span className="truncate">{loc.nativeLabel}</span>
            </option>
          ))}
        </select>
      </div>
    );
  }

  const quickStrip =
    quickLocales.length > 0 ? (
      <div
        role="group"
        aria-label={label}
        className={`flex flex-wrap gap-1 px-1.5 ${
          opensUp
            ? "mt-1 border-t border-rule pt-1.5"
            : "mb-1 border-b border-rule pb-1.5"
        }`}
      >
        {quickLocales.map((loc) => (
          <Link
            key={`q-${loc.slug}`}
            href={localizePath(pathname, loc.slug)}
            hrefLang={loc.hreflang}
            lang={loc.hreflang}
            prefetch={false}
            onClick={() => {
              markExplicitLocaleNavigation(loc.slug);
              recordExplicitLocaleSwitch(loc.slug, currentLocale);
              closePopover();
            }}
            className={`inline-flex items-center gap-1.5 rounded border border-rule bg-subtle px-2.5 font-semibold text-ink transition-colors hover:border-bull/50 ${
              opensUp ? "min-h-9 text-xs" : "py-1 text-[11px]"
            }`}
          >
            <CountryFlagIcon locale={loc.slug} />
            <span>{loc.nativeLabel}</span>
          </Link>
        ))}
      </div>
    ) : null;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex ${fullWidth ? "w-full" : ""}`}
      onBlur={(e) => {
        if (
          open &&
          e.relatedTarget instanceof Node &&
          !containerRef.current?.contains(e.relatedTarget)
        ) {
          closePopover();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        popoverTarget={popoverId}
        popoverTargetAction="toggle"
        aria-controls={popoverId}
        aria-expanded={open}
        aria-label={`${label}: ${activeLocale.nativeLabel}`}
        onClick={handleTriggerClick}
        className={`group inline-flex cursor-pointer items-center justify-between gap-1.5 rounded-md border border-rule bg-surface text-ink transition-colors hover:border-rule-strong hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull ${
          fullWidth
            ? "h-11 w-full px-3 text-sm font-medium"
            : "h-8 px-2.5 text-xs font-medium whitespace-nowrap"
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <CountryFlagIcon locale={activeLocale.slug} />
          <Globe
            className="hidden h-3.5 w-3.5 shrink-0 text-muted group-hover:text-ink"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate">{activeLocale.nativeLabel}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 group-hover:text-ink ${
            opensUp ? "rotate-180 group-aria-expanded:rotate-0" : "group-aria-expanded:rotate-180"
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        data-placement={opensUp ? "up" : "down"}
        data-fallback-open={fallbackOpen ? "true" : undefined}
        className={`kk-lang-popover rounded-md border border-rule-strong bg-surface p-1.5 text-ink shadow-xl ${
          fullWidth ? "w-[min(18rem,calc(100vw-2rem))]" : "w-52"
        }`}
      >
        {!opensUp && (
          <>
            <div className="mb-1 border-b border-rule px-2.5 pt-1 pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              {label}
            </div>
            {quickStrip}
          </>
        )}

        <nav aria-label={label}>
          <ul className="space-y-0.5">
            {SUPPORTED_LOCALES.map((loc) => {
              const isActive = loc.slug === activeLocale.slug;
              const isSuggested = !isActive && quickSet.has(loc.slug);
              return (
                <li key={loc.slug}>
                  <Link
                    href={localizePath(pathname, loc.slug)}
                    hrefLang={loc.hreflang}
                    lang={loc.hreflang}
                    prefetch={false}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      markExplicitLocaleNavigation(loc.slug);
                      recordExplicitLocaleSwitch(loc.slug, currentLocale);
                      closePopover();
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded px-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bull ${
                      opensUp ? "py-2.5 text-sm" : "py-2 text-xs"
                    } ${
                      isActive
                        ? "bg-subtle font-semibold text-ink"
                        : "font-medium text-muted hover:bg-subtle/70 hover:text-ink"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CountryFlagIcon locale={loc.slug} />
                      <span className="truncate">{loc.nativeLabel}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-2">
                      <span
                        className={`font-mono text-[10px] uppercase tracking-wider ${
                          isActive ? "text-bull" : "text-muted"
                        }`}
                      >
                        {loc.hreflang}
                      </span>
                      <span className="inline-flex h-3.5 w-3.5 items-center justify-center">
                        {isActive ? (
                          <Check
                            className="h-3.5 w-3.5 text-bull"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                        ) : isSuggested ? (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-brass"
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {opensUp && quickStrip}
      </div>
    </div>
  );
}
