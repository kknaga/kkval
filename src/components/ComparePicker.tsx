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
      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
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
          className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-base uppercase text-zinc-900 placeholder:normal-case placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none sm:h-8 sm:w-32 sm:flex-none sm:rounded-md sm:px-2.5 sm:text-xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="submit"
          className="h-11 shrink-0 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-zinc-700 sm:h-8 sm:rounded-md sm:px-3 sm:text-xs dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {buttonLabel}
        </button>
      </div>
    </form>
  );
}
