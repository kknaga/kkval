"use client";

import { usePathname, useRouter } from "next/navigation";
import { localizePath, SUPPORTED_LOCALES } from "@/lib/i18n/locales";

interface LanguageSwitcherProps {
  currentLocale: string;
  label: string;
  fullWidth?: boolean;
}

export function LanguageSwitcher({
  currentLocale,
  label,
  fullWidth = false,
}: LanguageSwitcherProps) {
  const pathname = usePathname() || "/";
  const router = useRouter();

  return (
    <label
      className={`inline-flex items-center ${fullWidth ? "w-full" : ""}`}
    >
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={currentLocale}
        onChange={(e) => {
          const nextLocale = e.target.value;
          router.push(localizePath(pathname, nextLocale));
        }}
        className={`kk-select h-11 px-3 text-base font-medium md:h-8 md:px-2 md:text-xs ${
          fullWidth ? "w-full" : ""
        }`}
      >
        {SUPPORTED_LOCALES.map((loc) => (
          <option key={loc.slug} value={loc.slug}>
            {loc.nativeLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
