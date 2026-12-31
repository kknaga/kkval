"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAdSenseClient } from "@/lib/adsense";
import {
  type AdSlotPosition,
  INITIAL_SCROLL_GATE_PX,
  LAZY_INTERSECTION_SETTLE_MS,
  getInitialViewportVisibilityRatio,
  isSlotEligibleForPush,
  resolveLazyRootMargin,
} from "./adViewability";

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>> & { loaded?: boolean };
    __kvAdsDeferred?: boolean;
  }
}

interface AdSlotProps {
  slotId?: string;
  variant: "leaderboard" | "in-article" | "sidebar";
  ariaLabel?: string;
  lazy?: boolean;
  slotPosition?: AdSlotPosition;
  rootMargin?: string;
}

const SIZE_CLASSES: Record<AdSlotProps["variant"], string> = {
  leaderboard: "min-h-[250px] sm:min-h-[90px] w-full max-w-full",
  "in-article": "min-h-[250px] sm:min-h-[120px] w-full max-w-full",
  sidebar: "min-h-[250px] w-full max-w-full",
};

const MOBILE_QUERY = "(max-width: 768px)";
const emptySubscribe = () => () => {};
const subscribeMobile = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
};
const getMobileSnapshot = () =>
  typeof window !== "undefined" ? window.matchMedia(MOBILE_QUERY).matches : false;
const getMobileServerSnapshot = () => false;

function ensureAdSenseScriptLoaded(clientId: string): void {
  if (
    process.env.NODE_ENV !== "production" ||
    typeof document === "undefined" ||
    !clientId
  ) {
    return;
  }
  const ds = document.documentElement.dataset;
  if (ds.adsenseLoaded === "true" || ds.adsenseBlocked === "true") return;
  if (document.querySelector('script[src*="adsbygoogle.js"]')) return;

  ds.adsenseRequested = "true";
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`;
  s.crossOrigin = "anonymous";
  s.onload = () => {
    document.documentElement.dataset.adsenseLoaded = "true";
  };
  s.onerror = () => {
    document.documentElement.dataset.adsenseBlocked = "true";
  };
  document.head.appendChild(s);
}

export function AdSlot({
  slotId,
  variant,
  ariaLabel = "Advertisement",
  lazy = true,
  slotPosition = "mid",
  rootMargin,
}: AdSlotProps) {
  const client = getAdSenseClient();
  const resolvedSlot =
    slotId ||
    (variant === "leaderboard"
      ? process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOP
      : variant === "in-article"
        ? process.env.NEXT_PUBLIC_ADSENSE_SLOT_MID
        : process.env.NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const isMobile = useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot,
  );
  const { rootMargin: effectiveRootMargin, bottomLookaheadPx } =
    resolveLazyRootMargin({
      isMobile,
      slotPosition,
      rootMargin,
    });

  const asideRef = useRef<HTMLElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const pushedRef = useRef(false);
  const [unfilled, setUnfilled] = useState(false);

  useEffect(() => {
    if (!mounted || !client || !resolvedSlot || unfilled) return;
    const aside = asideRef.current;
    const ins = insRef.current;
    if (!aside || !ins) return;

    let cancelled = false;
    let settleTimer: number | null = null;
    let pushIntersectionObserver: IntersectionObserver | null = null;
    let adsReadyObserver: MutationObserver | null = null;
    let scrollUpgradeHandler: (() => void) | null = null;
    let onVisibilityChange: (() => void) | null = null;
    let statusObserver: MutationObserver | null = null;
    let unfilledTimeout: number | null = null;
    let pushRaf = 0;

    const clearSettle = () => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const cleanupPushWatchers = () => {
      clearSettle();
      pushIntersectionObserver?.disconnect();
      pushIntersectionObserver = null;
      adsReadyObserver?.disconnect();
      adsReadyObserver = null;
      if (scrollUpgradeHandler) {
        window.removeEventListener("scroll", scrollUpgradeHandler);
        scrollUpgradeHandler = null;
      }
      if (onVisibilityChange) {
        document.removeEventListener("visibilitychange", onVisibilityChange);
        onVisibilityChange = null;
      }
      if (pushRaf) {
        window.cancelAnimationFrame(pushRaf);
        pushRaf = 0;
      }
    };

    const startStatusWatch = () => {
      if (statusObserver) return;
      const checkStatus = () => {
        if (ins.dataset.adStatus === "unfilled") {
          setUnfilled(true);
          return true;
        }
        return ins.dataset.adStatus === "filled";
      };

      if (checkStatus()) return;

      if (typeof MutationObserver !== "undefined") {
        statusObserver = new MutationObserver(() => {
          if (checkStatus()) statusObserver?.disconnect();
        });
        statusObserver.observe(ins, {
          attributes: true,
          attributeFilter: ["data-ad-status"],
        });
      }

      unfilledTimeout = window.setTimeout(() => {
        if (
          ins.dataset.adStatus === "unfilled" ||
          (!ins.dataset.adStatus && !ins.querySelector("iframe"))
        ) {
          setUnfilled(true);
        }
      }, 5000);
    };

    const tryPush = (): boolean => {
      if (cancelled || pushedRef.current) return true;
      if (!aside.isConnected || !ins.isConnected) return false;
      if (document.visibilityState === "hidden") return false;
      if (document.documentElement.dataset.adsenseBlocked === "true") {
        setUnfilled(true);
        pushedRef.current = true;
        return true;
      }

      const adsWin = window.adsbygoogle;
      if (
        !adsWin?.loaded &&
        document.documentElement.dataset.adsenseLoaded !== "true"
      ) {
        if (!window.__kvAdsDeferred) {
          ensureAdSenseScriptLoaded(client);
        }
        return false;
      }

      const rect = aside.getBoundingClientRect();
      if (
        !isSlotEligibleForPush({
          rect,
          viewportHeight: window.innerHeight || 0,
          scrollY: window.scrollY || 0,
          isLazy: lazy,
          bottomLookaheadPx,
        })
      ) {
        return false;
      }

      try {
        pushedRef.current = true;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        startStatusWatch();
      } catch {
        // Ignore adblocker errors
      }
      return true;
    };

    const scheduleDelayedPush = () => {
      if (cancelled || pushRaf || pushedRef.current) return;
      pushRaf = window.requestAnimationFrame(() => {
        pushRaf = 0;
        if (tryPush()) {
          cleanupPushWatchers();
        }
      });
    };

    const attachIntersectionObserver = () => {
      if (
        cancelled ||
        pushedRef.current ||
        typeof IntersectionObserver === "undefined"
      ) {
        return;
      }
      pushIntersectionObserver?.disconnect();
      clearSettle();
      pushIntersectionObserver = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) {
            clearSettle();
            return;
          }
          const rect = aside.getBoundingClientRect();
          if (rect.bottom <= 0) {
            clearSettle();
            return;
          }
          const winH = window.innerHeight || 0;
          if (
            winH > 0 &&
            getInitialViewportVisibilityRatio(rect, winH) >= 0.5
          ) {
            clearSettle();
            scheduleDelayedPush();
            return;
          }
          if (settleTimer === null) {
            settleTimer = window.setTimeout(() => {
              settleTimer = null;
              if (cancelled || !aside.isConnected) return;
              const latestRect = aside.getBoundingClientRect();
              const latestWinH = window.innerHeight || 0;
              if (
                latestRect.bottom > 0 &&
                (latestWinH <= 0 ||
                  latestRect.top <= latestWinH + bottomLookaheadPx)
              ) {
                scheduleDelayedPush();
              }
            }, LAZY_INTERSECTION_SETTLE_MS);
          }
        },
        {
          rootMargin: lazy
            ? effectiveRootMargin
            : `0px 0px ${Math.max(bottomLookaheadPx, 200)}px 0px`,
          threshold: [0, 0.5],
        },
      );
      pushIntersectionObserver.observe(aside);
    };

    if (!tryPush()) {
      if (typeof IntersectionObserver !== "undefined") {
        if (lazy && (window.scrollY || 0) < INITIAL_SCROLL_GATE_PX) {
          pushIntersectionObserver = new IntersectionObserver(
            (entries) => {
              if (!entries.some((entry) => entry.isIntersecting)) return;
              const latestRect = aside.getBoundingClientRect();
              const latestWinH = window.innerHeight || 0;
              if (
                latestWinH > 0 &&
                getInitialViewportVisibilityRatio(latestRect, latestWinH) >= 0.5
              ) {
                scheduleDelayedPush();
              }
            },
            { rootMargin: "0px 0px 0px 0px", threshold: [0, 0.5] },
          );
          pushIntersectionObserver.observe(aside);

          scrollUpgradeHandler = () => {
            if ((window.scrollY || 0) < 16) return;
            if (scrollUpgradeHandler) {
              window.removeEventListener("scroll", scrollUpgradeHandler);
              scrollUpgradeHandler = null;
            }
            attachIntersectionObserver();
          };
          window.addEventListener("scroll", scrollUpgradeHandler, {
            passive: true,
          });
        } else {
          attachIntersectionObserver();
        }
      }

      if (typeof MutationObserver !== "undefined") {
        adsReadyObserver = new MutationObserver(scheduleDelayedPush);
        adsReadyObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-adsense-loaded", "data-adsense-blocked"],
        });
      }

      onVisibilityChange = () => {
        if (document.visibilityState !== "hidden") {
          scheduleDelayedPush();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
    }

    return () => {
      cancelled = true;
      cleanupPushWatchers();
      statusObserver?.disconnect();
      if (unfilledTimeout !== null) window.clearTimeout(unfilledTimeout);
    };
  }, [
    mounted,
    client,
    resolvedSlot,
    unfilled,
    lazy,
    effectiveRootMargin,
    bottomLookaheadPx,
  ]);

  if (!client || !resolvedSlot || unfilled) return null;

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className={`my-4 overflow-x-clip ${SIZE_CLASSES[variant]}`}
      />
    );
  }

  return (
    <aside
      ref={asideRef}
      aria-label={ariaLabel}
      className={`kk-ad-slot my-4 flex items-center justify-center overflow-hidden overflow-x-clip rounded-md border border-rule bg-subtle/40 ${SIZE_CLASSES[variant]}`}
    >
      <ins
        ref={insRef}
        className="adsbygoogle block w-full text-center"
        data-ad-client={client}
        data-ad-slot={resolvedSlot}
        data-ad-format="auto"
        data-full-width-responsive={isMobile ? "false" : "true"}
      />
    </aside>
  );
}
