"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MessageSquare, Search, X } from "lucide-react";
import { openFeedbackDialog } from "@/components/FeedbackWidget";
import { localizePath, stripLocalePrefix } from "@/lib/i18n/locales";
import type { Messages } from "@/lib/i18n/messages";
import type { RiskFeedMessages } from "@/lib/risk-feed/messages";
import { useWatchlist } from "@/lib/watchlist";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TickerSearch } from "@/components/TickerSearch";

interface SiteHeaderProps {
  locale: string;
  nav: Messages["nav"];
  riskNav: RiskFeedMessages["nav"];
  feedbackLabel?: string;
}

const QUICK_TICKERS = ["AAPL", "NVDA", "MSFT", "RGTI", "IONQ", "LCID"] as const;

export function SiteHeader({
  locale,
  nav,
  riskNav,
  feedbackLabel = "Feedback",
}: SiteHeaderProps) {
  const pathname = usePathname() || "/";
  const { pathnameWithoutLocale } = stripLocalePrefix(pathname);
  const { tickers, ready } = useWatchlist();
  const watchCount = ready ? tickers.length : 0;

  const searchDialogRef = useRef<HTMLDialogElement>(null);
  const menuDialogRef = useRef<HTMLDialogElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Close open dialogs when route navigation completes
  useEffect(() => {
    searchDialogRef.current?.close();
    menuDialogRef.current?.close();
  }, [pathname]);

  function openSearch() {
    setSearchOpen(true);
    searchDialogRef.current?.showModal();
  }

  function closeSearch() {
    searchDialogRef.current?.close();
  }

  function openMenu() {
    menuDialogRef.current?.showModal();
  }

  function closeMenu() {
    menuDialogRef.current?.close();
  }

  const isHome = pathnameWithoutLocale === "/";
  const isScreen = pathnameWithoutLocale.startsWith("/screen");
  const isCompare = pathnameWithoutLocale.startsWith("/compare");
  const isWatchlist = pathnameWithoutLocale.startsWith("/watchlist");

  const desktopLinkClass = (active: boolean) =>
    active
      ? "font-semibold text-bull underline decoration-brass-line decoration-2 underline-offset-[10px]"
      : "text-muted transition-colors hover:text-ink";

  const drawerLinkClass = (active: boolean) =>
    active
      ? "flex min-h-11 items-center justify-between rounded-md border border-bull-border bg-bull-bg px-3.5 py-2.5 text-sm font-semibold text-bull"
      : "flex min-h-11 items-center justify-between rounded-md px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-subtle";

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-rule bg-surface/95 pt-[env(safe-area-inset-top)] shadow-[0_1px_0_0_var(--accent-brass-line)]/25 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8 md:h-16 md:gap-4">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href={localizePath("/", locale)}
              aria-current={isHome ? "page" : undefined}
              className="inline-flex shrink-0 items-center gap-2.5 text-ink transition-opacity hover:opacity-85"
            >
              <Image
                src="/logo.svg"
                alt="kkval.com"
                width={30}
                height={30}
                unoptimized
                priority
                className="h-7 w-7 shrink-0 sm:h-[30px] sm:w-[30px]"
              />
                <span className="font-display text-[21px] font-bold tracking-[-0.02em]">
                  kkval
                  <span className="text-brass">.com</span>
                </span>
            </Link>

            <nav
              aria-label="Primary"
              className="hidden items-center gap-5 font-mono text-[11px] font-medium tracking-[0.1em] uppercase md:flex"
            >
              <Link
                href={localizePath("/", locale)}
                aria-current={isHome ? "page" : undefined}
                className={desktopLinkClass(isHome)}
              >
                {riskNav.riskFeed}
              </Link>
              <Link
                href={localizePath("/screen", locale)}
                aria-current={isScreen ? "page" : undefined}
                className={desktopLinkClass(isScreen)}
              >
                {riskNav.screener}
              </Link>
              <Link
                href={localizePath("/compare", locale)}
                aria-current={isCompare ? "page" : undefined}
                className={desktopLinkClass(isCompare)}
              >
                {riskNav.compare}
              </Link>
              <Link
                href={localizePath("/watchlist", locale)}
                aria-current={isWatchlist ? "page" : undefined}
                className={`${desktopLinkClass(isWatchlist)} inline-flex items-center gap-1.5`}
              >
                <span>{riskNav.watchlist}</span>
                {watchCount > 0 && (
                  <span className="rounded-full bg-[var(--accent-bull)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-bull)] tabular-nums">
                    {watchCount}
                  </span>
                )}
              </Link>
            </nav>
          </div>

          {/* Desktop search & controls */}
          <div className="hidden max-w-xs flex-1 md:block">
            <TickerSearch
              locale={locale}
              placeholder={nav.searchPlaceholder}
              buttonLabel={nav.searchButton}
              compact
            />
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <LanguageSwitcher
              currentLocale={locale}
              label={nav.languageLabel}
            />
            <ThemeToggle
              switchToDarkLabel={nav.switchToDark}
              switchToLightLabel={nav.switchToLight}
            />
          </div>

          {/* Mobile compact action buttons (44x44 touch targets) */}
          <div className="flex items-center gap-1.5 md:hidden">
            <button
              type="button"
              onClick={openSearch}
              aria-label={nav.search}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-rule bg-page text-ink transition-colors hover:bg-subtle"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
            <ThemeToggle
              switchToDarkLabel={nav.switchToDark}
              switchToLightLabel={nav.switchToLight}
            />
            <button
              type="button"
              onClick={openMenu}
              aria-label={nav.menu}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-rule bg-page text-ink transition-colors hover:bg-subtle"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Search Sheet Dialog */}
      <dialog
        ref={searchDialogRef}
        aria-label={nav.search}
        onClose={() => setSearchOpen(false)}
        onClick={(e) => {
          if (e.target === searchDialogRef.current) closeSearch();
        }}
        className="kk-sheet-dialog"
      >
        <div
          className="flex min-h-dvh flex-col justify-start px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSearch();
          }}
        >
          <div className="mx-auto w-full max-w-lg rounded-lg border border-rule-strong bg-surface p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-rule pb-2.5">
              <span className="font-mono text-xs font-semibold tracking-[0.12em] uppercase text-ink">
                {nav.search}
              </span>
              <button
                type="button"
                onClick={closeSearch}
                aria-label={nav.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {searchOpen && (
              <TickerSearch
                locale={locale}
                placeholder={nav.searchPlaceholder}
                buttonLabel={nav.searchButton}
                autoFocus
                onNavigate={closeSearch}
              />
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {QUICK_TICKERS.map((ticker) => (
                <Link
                  key={ticker}
                  href={localizePath(`/stock/${ticker}`, locale)}
                  onClick={closeSearch}
                  className="inline-flex min-h-10 items-center rounded-md border border-rule bg-page px-3 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:text-bull"
                >
                  {ticker}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </dialog>

      {/* Mobile Navigation Drawer Dialog */}
      <dialog
        ref={menuDialogRef}
        aria-label={nav.menu}
        onClick={(e) => {
          if (e.target === menuDialogRef.current) closeMenu();
        }}
        className="kk-sheet-dialog"
      >
        <div
          className="flex h-dvh justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMenu();
          }}
        >
          <div className="flex h-full w-[min(21rem,88dvw)] flex-col overflow-y-auto border-l border-rule-strong bg-surface px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <span className="font-display text-lg font-bold text-ink">
                kkval
                <span className="text-brass">.com</span>
              </span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label={nav.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile" className="mt-4 flex-1 space-y-1.5">
              <Link
                href={localizePath("/", locale)}
                aria-current={isHome ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isHome)}
              >
                {riskNav.riskFeed}
              </Link>
              <Link
                href={localizePath("/screen", locale)}
                aria-current={isScreen ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isScreen)}
              >
                {riskNav.screener}
              </Link>
              <Link
                href={localizePath("/compare", locale)}
                aria-current={isCompare ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isCompare)}
              >
                {riskNav.compare}
              </Link>
              <Link
                href={localizePath("/watchlist", locale)}
                aria-current={isWatchlist ? "page" : undefined}
                onClick={closeMenu}
                className={`${drawerLinkClass(isWatchlist)} justify-between`}
              >
                <span>{riskNav.watchlist}</span>
                {watchCount > 0 && (
                  <span className="rounded-full bg-[var(--accent-bull)]/15 px-2 py-0.5 font-mono text-xs text-[var(--accent-bull)]">
                    {watchCount}
                  </span>
                )}
              </Link>
            </nav>

            <div className="mt-4 border-t border-rule pt-3">
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  openFeedbackDialog();
                }}
                aria-label={feedbackLabel}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bull"
              >
                <MessageSquare className="h-4 w-4 shrink-0 text-bull" aria-hidden="true" />
                <span>{feedbackLabel}</span>
              </button>
            </div>

            <div className="mt-4 border-t border-rule pt-4">
              <div className="mb-2 font-mono text-[11px] font-medium tracking-wider uppercase text-muted">
                {nav.languageLabel}
              </div>
              <LanguageSwitcher
                currentLocale={locale}
                label={nav.languageLabel}
                fullWidth
              />
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
