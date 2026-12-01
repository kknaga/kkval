"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { localizePath } from "@/lib/i18n/locales";
import { canonicalizeComparePair } from "@/lib/seo";

interface ComparePickerProps {
  baseTicker: string;
  locale: string;
  label: string;
  placeholder: string;
  buttonLabel: string;
}

export function ComparePicker({
  baseTicker,
  locale,
  label,
  placeholder,
  buttonLabel,
}: ComparePickerProps) {
  const router = useRouter();
  const [other, setOther] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = other.trim().toUpperCase();
    if (!clean || clean === baseTicker.toUpperCase()) return;
    const { slug } = canonicalizeComparePair(baseTicker, clean);
    router.push(localizePath(`/compare/${slug}`, locale));
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
    >
      <span className="font-mono text-[11px] font-medium tracking-wider uppercase text-muted">
        {label}:
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
        <input
          type="text"
          value={other}
          onChange={(e) => setOther(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-md border border-rule bg-page px-3 font-mono text-base uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:text-muted/80 focus:border-bull focus:outline-none sm:h-8 sm:w-32 sm:flex-none sm:px-2.5 sm:text-xs"
        />
        <button
          type="submit"
          className="h-11 shrink-0 cursor-pointer rounded-md bg-board px-4 font-mono text-xs font-semibold tracking-wider uppercase text-board-ink transition-colors hover:bg-bull sm:h-8 sm:px-3 sm:text-[11px]"
        >
          {buttonLabel}
        </button>
      </div>
    </form>
  );
}
