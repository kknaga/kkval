"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { localizePath } from "@/lib/i18n/locales";
import { canonicalizeComparePair } from "@/lib/seo";
import { TickerAutocompleteInput } from "@/components/TickerAutocompleteInput";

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

  function navigateToCompare(targetTicker: string) {
    const clean = targetTicker.trim().toUpperCase();
    if (!clean || clean === baseTicker.toUpperCase()) return;
    const { slug } = canonicalizeComparePair(baseTicker, clean);
    router.push(localizePath(`/compare/${slug}`, locale));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    navigateToCompare(other);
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
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <TickerAutocompleteInput
            value={other}
            onChange={setOther}
            onSelectTicker={(ticker) => navigateToCompare(ticker)}
            placeholder={placeholder}
            ariaLabel={placeholder}
            excludeTickers={[baseTicker]}
            compact
          />
        </div>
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
