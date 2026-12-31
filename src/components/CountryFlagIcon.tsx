import { normalizeLocaleSlug } from "@/lib/i18n/locales";

/**
 * Tiny crisp inline SVG flags for kkval's 7 supported locales (zero network requests).
 */
export function CountryFlagIcon({
  locale,
  className = "h-3 w-4 shrink-0 rounded-[2px] ring-1 ring-inset ring-black/10 dark:ring-white/15",
}: {
  locale: string;
  className?: string;
}) {
  const slug = normalizeLocaleSlug(locale) ?? "en";

  switch (slug) {
    case "es":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#006847" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
          <circle cx="12" cy="8" r="1.6" fill="#8C6239" />
        </svg>
      );
    case "ko":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path d="M12 4a4 4 0 0 1 0 8 2 2 0 0 1 0-4 2 2 0 0 0 0-4Z" fill="#CD2E3A" />
          <path d="M12 12a4 4 0 0 1 0-8 2 2 0 0 1 0 4 2 2 0 0 0 0 4Z" fill="#0047A0" />
          <path d="M4.5 4.2l2-1.4M5.1 5.1l2-1.4M17.5 11.8l2-1.4M18.1 12.7l2-1.4M17.5 4.2l2 1.4M4.5 11.8l2 1.4" stroke="#111111" strokeWidth="0.9" />
        </svg>
      );
    case "pt":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#009B3A" />
          <polygon points="12,2 21,8 12,14 3,8" fill="#FEDF00" />
          <circle cx="12" cy="8" r="3" fill="#002776" />
          <path d="M9.1 7.3c1.9-.6 3.9-.4 5.8.6" stroke="#FFFFFF" strokeWidth="0.8" fill="none" />
        </svg>
      );
    case "ja":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.2" fill="#BC002D" />
        </svg>
      );
    case "zh-tw":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FE0000" />
          <rect width="12" height="8" fill="#000095" />
          <circle cx="6" cy="4" r="2" fill="#FFFFFF" />
          <circle cx="6" cy="4" r="1.4" fill="#000095" />
          <circle cx="6" cy="4" r="1" fill="#FFFFFF" />
        </svg>
      );
    case "de":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.34" fill="#111111" />
          <rect y="5.33" width="24" height="5.34" fill="#DD0000" />
          <rect y="10.66" width="24" height="5.34" fill="#FFCE00" />
        </svg>
      );
    case "en":
    default:
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path d="M0 0h24v1.8H0zm0 3.6h24v1.8H0zm0 3.6h24V9H0zm0 3.6h24v1.8H0zm0 3.4h24V16H0z" fill="#B22234" />
          <rect width="10.5" height="9" fill="#3C3B6E" />
          <circle cx="2.5" cy="2.3" r="0.6" fill="#FFFFFF" />
          <circle cx="5.2" cy="2.3" r="0.6" fill="#FFFFFF" />
          <circle cx="8" cy="2.3" r="0.6" fill="#FFFFFF" />
          <circle cx="3.8" cy="4.5" r="0.6" fill="#FFFFFF" />
          <circle cx="6.6" cy="4.5" r="0.6" fill="#FFFFFF" />
          <circle cx="2.5" cy="6.7" r="0.6" fill="#FFFFFF" />
          <circle cx="5.2" cy="6.7" r="0.6" fill="#FFFFFF" />
          <circle cx="8" cy="6.7" r="0.6" fill="#FFFFFF" />
        </svg>
      );
  }
}
