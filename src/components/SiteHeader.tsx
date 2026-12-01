"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Search, X } from "lucide-react";
import { localizePath, stripLocalePrefix } from "@/lib/i18n/locales";
import type { Messages } from "@/lib/i18n/messages";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TickerSearch } from "@/components/TickerSearch";

interface SiteHeaderProps {
  locale: string;
  nav: Messages["nav"];
  screenerLinks: Array<{ slug: string; title: string }>;
}

const QUICK_TICKERS = ["AAPL", "NVDA", "MSFT", "RGTI", "IONQ", "LCID"] as const;

export function SiteHeader({ locale, nav, screenerLinks }: SiteHeaderProps) {
  const pathname = usePathname() || "/";
  const { pathnameWithoutLocale } = stripLocalePrefix(pathname);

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
  const isMethodology = pathnameWithoutLocale.startsWith("/methodology");

  const desktopLinkClass = (active: boolean) =>
    active
      ? "font-semibold text-emerald-700 underline decoration-2 underline-offset-8 dark:text-emerald-400"
      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100";

  const drawerLinkClass = (active: boolean) =>
    active
      ? "flex min-h-11 items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/60"
      : "flex min-h-11 items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/80";

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm dark:border-zinc-800/80 dark:bg-zinc-950/95">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8 md:h-16 md:gap-4">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href={localizePath("/", locale)}
              aria-current={isHome ? "page" : undefined}
              className="inline-flex shrink-0 items-center gap-2 text-zinc-900 transition-opacity hover:opacity-85 dark:text-zinc-100"
            >
              <Image
                src="/logo.svg"
                alt="kkval.com"
                width={28}
                height={28}
                unoptimized
                priority
                className="h-7 w-7 shrink-0"
              />
              <span className="font-brand text-[19px] font-bold tracking-[-0.04em]">
                kkval
                <span className="text-emerald-600 dark:text-emerald-400">
                  .com
                </span>
              </span>
            </Link>

            <nav
              aria-label="Primary"
              className="hidden items-center gap-6 text-sm font-medium md:flex"
            >
              <Link
                href={localizePath("/screen", locale)}
                aria-current={isScreen ? "page" : undefined}
                className={desktopLinkClass(isScreen)}
              >
                {nav.screeners}
              </Link>
              <Link
                href={localizePath("/compare", locale)}
                aria-current={isCompare ? "page" : undefined}
                className={desktopLinkClass(isCompare)}
              >
                {nav.compare}
              </Link>
              <Link
                href={localizePath("/methodology", locale)}
                aria-current={isMethodology ? "page" : undefined}
                className={desktopLinkClass(isMethodology)}
              >
                {nav.methodology}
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
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
          <div className="mx-auto w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {nav.search}
              </span>
              <button
                type="button"
                onClick={closeSearch}
                aria-label={nav.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
                  className="inline-flex min-h-10 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs font-semibold text-zinc-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-emerald-400"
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
          <div className="flex h-full w-[min(21rem,88dvw)] flex-col overflow-y-auto border-l border-zinc-200 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <span className="font-brand text-base font-bold text-zinc-900 dark:text-zinc-100">
                kkval
                <span className="text-emerald-600 dark:text-emerald-400">
                  .com
                </span>
              </span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label={nav.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
                {nav.home}
              </Link>
              <Link
                href={localizePath("/screen", locale)}
                aria-current={isScreen ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isScreen)}
              >
                {nav.screeners}
              </Link>

              <details className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/50">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  <span>{nav.quickScreeners}</span>
                  <ChevronDown
                    className="h-4 w-4 text-zinc-400"
                    aria-hidden="true"
                  />
                </summary>
                <div className="space-y-1 border-t border-zinc-200/80 px-2 py-2 dark:border-zinc-800">
                  {screenerLinks.map((item) => {
                    const active = pathnameWithoutLocale === `/screen/${item.slug}`;
                    return (
                      <Link
                        key={item.slug}
                        href={localizePath(`/screen/${item.slug}`, locale)}
                        aria-current={active ? "page" : undefined}
                        onClick={closeMenu}
                        className={`flex min-h-10 items-center rounded-lg px-2.5 py-2 text-xs leading-snug ${
                          active
                            ? "bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        }`}
                      >
                        {item.title}
                      </Link>
                    );
                  })}
                </div>
              </details>

              <Link
                href={localizePath("/compare", locale)}
                aria-current={isCompare ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isCompare)}
              >
                {nav.compare}
              </Link>
              <Link
                href={localizePath("/methodology", locale)}
                aria-current={isMethodology ? "page" : undefined}
                onClick={closeMenu}
                className={drawerLinkClass(isMethodology)}
              >
                {nav.methodology}
              </Link>
            </nav>

            <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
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
