"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { CountryFlagIcon } from "@/components/CountryFlagIcon";
import { getLocaleMeta, localizePath } from "@/lib/i18n/locales";
import {
  consumeExplicitLocaleNavigation,
  evaluateInboundLocalePrompt,
  isLocalePromptDismissedInSession,
  markExplicitLocaleNavigation,
  markLocalePromptDismissedInSession,
  readLocalePreferenceStore,
  recordExplicitLocaleSwitch,
  recordLocalePromptDismissedInStore,
  recordStayInLocaleInStore,
  writeLocalePreferenceStore,
} from "@/lib/i18n/localePreference";
import type { LocalePromptStrings } from "@/lib/i18n/localePromptStrings";

interface PromptState {
  preferredLocale: string;
  source: "history" | "browser";
}

export default function LocaleSwitchPrompt({ locale }: { locale: string }) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const evaluatedRef = useRef(false);
  const handledRef = useRef(false);

  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [strings, setStrings] = useState<LocalePromptStrings | null>(null);

  useEffect(() => {
    if (evaluatedRef.current || typeof window === "undefined") return;
    if (navigator.webdriver) return;
    try {
      if (window.self !== window.top) return;
    } catch {
      return;
    }

    const wasExplicit = consumeExplicitLocaleNavigation(locale);
    const dismissedInSession = isLocalePromptDismissedInSession(locale);
    const browserLanguages = navigator.languages?.length
      ? navigator.languages
      : navigator.language
        ? [navigator.language]
        : [];

    const decision = evaluateInboundLocalePrompt(
      readLocalePreferenceStore(),
      locale,
      {
        wasExplicitSwitchToCurrent: wasExplicit,
        dismissedInSession,
        browserLanguages,
      },
    );

    evaluatedRef.current = true;
    if (!decision.shouldPrompt || !decision.preferredLocale || !decision.source) {
      return;
    }

    if (document.querySelector("dialog[open]")) return;
    const preferredLocale = decision.preferredLocale;
    const source = decision.source;
    const targetMeta = getLocaleMeta(preferredLocale);
    const currentMeta = getLocaleMeta(locale);

    let cancelled = false;
    void import("@/lib/i18n/localePromptStrings").then((mod) => {
      if (cancelled) return;
      handledRef.current = false;
      setStrings(
        mod.getLocalePromptStrings(
          preferredLocale,
          targetMeta.nativeLabel,
          currentMeta.nativeLabel,
          source,
        ),
      );
      setPrompt({ preferredLocale, source });
    });

    return () => {
      cancelled = true;
    };
  }, [locale]);

  const handleDismiss = useCallback(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    writeLocalePreferenceStore(
      recordLocalePromptDismissedInStore(readLocalePreferenceStore()),
    );
    markLocalePromptDismissedInSession(locale);
    setPrompt(null);
  }, [locale]);

  const handleStay = useCallback(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    writeLocalePreferenceStore(
      recordStayInLocaleInStore(readLocalePreferenceStore(), locale),
    );
    markLocalePromptDismissedInSession(locale);
    setPrompt(null);
  }, [locale]);

  const handleSwitch = useCallback(() => {
    if (!prompt || handledRef.current) return;
    handledRef.current = true;
    const target = prompt.preferredLocale;
    markExplicitLocaleNavigation(target);
    recordExplicitLocaleSwitch(target, locale);
    setPrompt(null);
    const base = localizePath(pathname, target);
    const qs = searchParams.toString();
    router.replace(qs ? `${base}?${qs}` : base);
  }, [prompt, locale, pathname, searchParams, router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (prompt && strings) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if another modal raced open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [prompt, strings]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !prompt) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        handleDismiss();
      }
    };
    dialog.addEventListener("keydown", onKeyDown);

    let cleanupOutside: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = dialog.open && isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && dialog.open && isOutside(e)) {
          handleDismiss();
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupOutside = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("keydown", onKeyDown);
      cleanupOutside?.();
    };
  }, [prompt, handleDismiss]);

  if (!prompt || !strings) return null;

  const targetMeta = getLocaleMeta(prompt.preferredLocale);
  const currentMeta = getLocaleMeta(locale);

  return (
    <dialog
      ref={dialogRef}
      lang={targetMeta.hreflang}
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={handleDismiss}
      className="m-auto w-[min(400px,calc(100vw-24px))] rounded-md border border-rule bg-surface p-0 text-ink shadow-xl backdrop:bg-black/45"
    >
      <div className="space-y-3.5 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <CountryFlagIcon locale={targetMeta.slug} />
            <h2 id={titleId} className="truncate text-sm font-semibold text-ink">
              {strings.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={strings.closeLabel}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-bull"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p id={descId} className="text-sm leading-relaxed text-muted">
          {strings.body}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleSwitch}
            className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-sm bg-board px-3.5 py-2 text-xs font-semibold text-board-ink transition-colors hover:bg-bull focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
          >
            <CountryFlagIcon locale={targetMeta.slug} />
            <span>{strings.switchBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleStay}
            className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-sm border border-rule bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
          >
            <CountryFlagIcon locale={currentMeta.slug} />
            <span>{strings.stayBtn}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
