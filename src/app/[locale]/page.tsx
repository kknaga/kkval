import Link from "next/link";
import { notFound } from "next/navigation";
import { cleanCompanyName, formatTradeImpact } from "@/lib/format-stake-pct";
import {
  formatCompactCurrency,
  formatPercent,
  localizePath,
  normalizeLocaleSlug,
} from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { getHomePageData, SCREENER_SLUGS } from "@/lib/queries/companies";
import { absoluteUrl, serializeJsonLd } from "@/lib/seo";
import { AdSlot } from "@/components/AdSlot";
import { FloorTickerTape, type FloorTapeItem } from "@/components/FloorTickerTape";
import { TickerSearch } from "@/components/TickerSearch";

export const revalidate = 300;

const DEFAULT_COMPARE_PAIRS = [
  ["AAPL", "MSFT"],
  ["NVDA", "AMD"],
  ["IONQ", "RGTI"],
  ["LCID", "RIVN"],
  ["MARA", "RIOT"],
  ["NVO", "LLY"],
];

const FALLBACK_TAPE_TICKERS = ["AAPL", "NVDA", "MSFT", "RGTI", "IONQ", "LLY"];

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();

  const msg = getMessages(locale);
  const data = await getHomePageData();

  const tapeItems: FloorTapeItem[] = [];
  const seenTape = new Set<string>();

  for (const b of data.recentBuys.slice(0, 6)) {
    const impact = formatTradeImpact({
      action: "P",
      shares: b.shares,
      sharesAfter: b.sharesAfter,
    });
    const val = formatCompactCurrency(b.totalValueUsd, "USD", locale);
    tapeItems.push({
      ticker: b.ticker,
      metric: impact ? `${impact} (${val})` : `+${val}`,
      tone: "bull",
      href: localizePath(`/stock/${b.ticker}`, locale),
    });
    seenTape.add(b.ticker);
  }

  for (const { company, snapshot } of data.lowRunwayList.slice(0, 6)) {
    if (seenTape.has(company.ticker)) continue;
    tapeItems.push({
      ticker: company.ticker,
      metric:
        snapshot.cashRunwayMonths !== null
          ? `${snapshot.cashRunwayMonths.toFixed(1)} ${msg.company.monthsSuffix}`
          : formatPercent(snapshot.shareDilution1yPct),
      tone: "bear",
      href: localizePath(`/stock/${company.ticker}`, locale),
    });
    seenTape.add(company.ticker);
  }

  for (const t of data.popularTickers.slice(0, 6)) {
    if (seenTape.has(t.ticker)) continue;
    tapeItems.push({
      ticker: t.ticker,
      metric: cleanCompanyName(t.name) || t.name,
      tone: "brass",
      href: localizePath(`/stock/${t.ticker}`, locale),
    });
    seenTape.add(t.ticker);
  }

  if (tapeItems.length === 0) {
    for (const ticker of FALLBACK_TAPE_TICKERS) {
      tapeItems.push({
        ticker,
        metric: msg.nav.searchButton,
        tone: "brass",
        href: localizePath(`/stock/${ticker}`, locale),
      });
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "kkval.com",
    url: absoluteUrl(localizePath("/", locale)),
    potentialAction: {
      "@type": "SearchAction",
      target: `${absoluteUrl("/stock/{search_term_string}")}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <FloorTickerTape
        items={tapeItems}
        label={msg.home.floorTapeLabel}
        pauseLabel={msg.home.pauseTicker}
        playLabel={msg.home.playTicker}
      />

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:space-y-14 sm:px-8 sm:py-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />

        {/* Broadsheet Masthead & Floor Lookup Desk */}
        <section className="py-4 text-center sm:py-8">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-center justify-center gap-3">
              <span className="hidden h-px w-10 bg-brass-line/70 sm:inline-block" aria-hidden="true" />
              <p className="font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-brass">
                {msg.home.eyebrow}
              </p>
              <span className="hidden h-px w-10 bg-brass-line/70 sm:inline-block" aria-hidden="true" />
            </div>

            <h1 className="mt-4 font-display text-3xl leading-[1.08] font-bold tracking-tight text-ink sm:mt-5 sm:text-5xl lg:text-[3.35rem]">
              {msg.home.headline}
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              {msg.home.subhead}
            </p>

            <div className="mx-auto mt-6 max-w-xl sm:mt-8">
              <TickerSearch
                locale={locale}
                placeholder={msg.nav.searchPlaceholder}
                buttonLabel={msg.nav.searchButton}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:mt-6">
              {data.totalIndexed > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded border border-brass-line/50 bg-subtle px-2.5 py-1 font-mono text-[11px] font-semibold text-brass tabular-nums">
                  <span className="h-1.5 w-1.5 rotate-45 bg-brass" aria-hidden="true" />
                  {data.totalIndexed.toLocaleString()} {msg.home.companiesIndexed}
                </span>
              )}
              <span className="sr-only">{msg.home.quickQuotesLabel}</span>
              {data.popularTickers.slice(0, 8).map((t) => (
                <Link
                  key={t.ticker}
                  href={localizePath(`/stock/${t.ticker}`, locale)}
                  className="inline-flex min-h-9 items-center rounded border border-rule bg-page px-3 py-1 font-mono text-xs font-semibold tracking-wide text-ink transition-colors hover:border-bull hover:bg-bull-bg hover:text-bull"
                >
                  {t.ticker}
                </Link>
              ))}
              <Link
                href={localizePath("/calculator", locale)}
                className="inline-flex min-h-9 items-center rounded border border-bull-border bg-bull-bg px-3 py-1 font-mono text-xs font-semibold tracking-wide text-bull transition-colors hover:underline"
              >
                {msg.nav.calculator} →
              </Link>
            </div>
          </div>

          {/* 3-Pillar Investor Intent Strip */}
          <div className="mt-10 grid divide-y divide-rule border-y border-rule py-6 text-left sm:mt-12 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:py-7">
            <div className="pb-4 sm:pr-6 sm:pb-0">
              <div className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase text-brass">
                {msg.home.pillar1Tag}
              </div>
              <h2 className="mt-1.5 font-display text-lg font-bold text-ink">
                {msg.home.pillar1Title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {msg.home.pillar1Body}
              </p>
            </div>

            <div className="py-4 sm:px-6 sm:py-0">
              <div className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase text-brass">
                {msg.home.pillar2Tag}
              </div>
              <h2 className="mt-1.5 font-display text-lg font-bold text-ink">
                {msg.home.pillar2Title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {msg.home.pillar2Body}
              </p>
            </div>

            <div className="pt-4 sm:pt-0 sm:pl-6">
              <div className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase text-brass">
                {msg.home.pillar3Tag}
              </div>
              <h2 className="mt-1.5 font-display text-lg font-bold text-ink">
                {msg.home.pillar3Title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {msg.home.pillar3Body}
              </p>
            </div>
          </div>
        </section>

        <AdSlot variant="leaderboard" />

        {/* Interactive Valuation Calculator Callout */}
        <section className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs">
          <div className="flex flex-col justify-between gap-5 p-5 sm:p-7 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <div className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-brass">
                {msg.home.calculatorEyebrow}
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {msg.home.calculatorHeading}
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {msg.home.calculatorSub}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {(["AAPL", "MSFT", "NVDA", "LLY", "RGTI"] as const).map(
                  (sym) => (
                    <Link
                      key={sym}
                      href={localizePath(`/calculator?ticker=${sym}`, locale)}
                      className="inline-flex min-h-9 items-center rounded border border-rule bg-page px-2.5 py-1 font-mono text-xs font-semibold text-ink transition-colors hover:border-bull hover:text-bull"
                    >
                      {sym}
                    </Link>
                  ),
                )}
              </div>
            </div>
            <Link
              href={localizePath("/calculator", locale)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-bull px-5 py-3 font-mono text-xs font-bold tracking-wider uppercase text-white transition-opacity hover:opacity-90"
            >
              {msg.home.calculatorCta} →
            </Link>
          </div>
        </section>

        {/* Two-Column Physical Quote Boards: Watchlist + Insider Buys */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs">
            <div className="border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#f88a8f]" aria-hidden="true">
                  ▼
                </span>
                <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
                  {msg.home.watchlistHeading}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-board-ink/75">
                {msg.home.watchlistSub}
              </p>
            </div>

            <div className="p-4 sm:p-6">
              {data.lowRunwayList.length === 0 ? (
                <p className="py-6 text-sm text-muted">{msg.screen.empty}</p>
              ) : (
                <>
                  {/* Mobile Tappable List */}
                  <div className="divide-y divide-rule sm:hidden">
                    {data.lowRunwayList.map(({ company, snapshot }) => (
                      <Link
                        key={company.cik}
                        href={localizePath(`/stock/${company.ticker}`, locale)}
                        className="flex min-h-14 items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-sm font-bold text-bull">
                            {company.ticker}
                          </div>
                          <div className="truncate text-xs text-muted">
                            {cleanCompanyName(company.name) || company.name}
                          </div>
                        </div>
                        <div className="tabular-nums shrink-0 text-right">
                          <div className="font-mono text-sm font-semibold text-bear">
                            {snapshot.cashRunwayMonths?.toFixed(1)}{" "}
                            {msg.company.monthsSuffix}
                          </div>
                          <div className="font-mono text-xs text-muted">
                            {formatPercent(snapshot.shareDilution1yPct)}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  {/* Desktop Ledger Table */}
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={msg.home.watchlistHeading}
                    className="hidden overflow-x-auto sm:block"
                  >
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                          <th className="py-2.5 pr-4 font-semibold">{msg.screen.colTicker}</th>
                          <th className="py-2.5 pr-4 font-semibold">{msg.screen.colCompany}</th>
                          <th className="py-2.5 pr-4 text-right font-semibold">{msg.screen.colRunway}</th>
                          <th className="py-2.5 text-right font-semibold">{msg.screen.colDilution1y}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {data.lowRunwayList.map(({ company, snapshot }) => (
                          <tr
                            key={company.cik}
                            className="transition-colors hover:bg-subtle/45"
                          >
                            <td className="py-3 pr-4 font-mono font-bold">
                              <Link
                                href={localizePath(`/stock/${company.ticker}`, locale)}
                                className="text-bull hover:underline"
                              >
                                {company.ticker}
                              </Link>
                            </td>
                            <td className="max-w-[200px] truncate py-3 pr-4 text-ink">
                              {cleanCompanyName(company.name) || company.name}
                            </td>
                            <td className="tabular-nums py-3 pr-4 text-right font-mono font-semibold text-bear">
                              {snapshot.cashRunwayMonths?.toFixed(1)}{" "}
                              {msg.company.monthsSuffix}
                            </td>
                            <td className="tabular-nums py-3 text-right font-mono text-muted">
                              {formatPercent(snapshot.shareDilution1yPct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-md border border-rule bg-surface shadow-xs">
            <div className="border-b border-brass-line/40 bg-board px-4 py-3.5 text-board-ink sm:px-6">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#6ee7a8]" aria-hidden="true">
                  ▲
                </span>
                <h2 className="font-display text-lg font-bold tracking-tight text-board-ink sm:text-xl">
                  {msg.home.insidersHeading}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-board-ink/75">
                {msg.home.insidersSub}
              </p>
            </div>

            <div className="p-4 sm:p-6">
              {data.recentBuys.length === 0 ? (
                <p className="py-6 text-sm text-muted">{msg.company.noInsiders}</p>
              ) : (
                <>
                  {/* Mobile Tappable List */}
                  <div className="divide-y divide-rule sm:hidden">
                    {data.recentBuys.map((b, idx) => {
                      const impact = formatTradeImpact({
                        action: "P",
                        shares: b.shares,
                        sharesAfter: b.sharesAfter,
                      });
                      return (
                        <Link
                          key={`${b.ticker}-${b.filingDate}-${idx}`}
                          href={localizePath(`/stock/${b.ticker}`, locale)}
                          className="flex min-h-14 items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-bull">
                                {b.ticker}
                              </span>
                              <span className="tabular-nums font-mono text-[11px] text-muted">
                                {b.filingDate}
                              </span>
                            </div>
                            <div className="truncate text-xs text-muted">
                              {b.ownerName}
                            </div>
                          </div>
                          <div className="tabular-nums shrink-0 text-right font-mono">
                            {impact ? (
                              <>
                                <div className="text-sm font-bold text-bull">
                                  {impact}
                                </div>
                                <div className="text-xs text-muted">
                                  {formatCompactCurrency(b.totalValueUsd, "USD", locale)}
                                </div>
                              </>
                            ) : (
                              <span className="text-sm font-semibold text-bull">
                                {formatCompactCurrency(b.totalValueUsd, "USD", locale)}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>

                  {/* Desktop Ledger Table */}
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={msg.home.insidersHeading}
                    className="hidden overflow-x-auto sm:block"
                  >
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-rule-strong/30 font-mono text-[11px] tracking-wider uppercase text-muted">
                          <th className="py-2.5 pr-4 font-semibold">{msg.screen.colTicker}</th>
                          <th className="py-2.5 pr-4 font-semibold">{msg.company.colInsider}</th>
                          <th className="py-2.5 pr-4 text-right font-semibold">{msg.company.colValue}</th>
                          <th className="py-2.5 text-right font-semibold">{msg.company.colDate}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {data.recentBuys.map((b, idx) => {
                          const impact = formatTradeImpact({
                            action: "P",
                            shares: b.shares,
                            sharesAfter: b.sharesAfter,
                          });
                          return (
                            <tr
                              key={`${b.ticker}-${b.filingDate}-${idx}`}
                              className="transition-colors hover:bg-subtle/45"
                            >
                              <td className="py-3 pr-4 font-mono font-bold">
                                <Link
                                  href={localizePath(`/stock/${b.ticker}`, locale)}
                                  className="text-bull hover:underline"
                                >
                                  {b.ticker}
                                </Link>
                              </td>
                              <td className="max-w-[180px] truncate py-3 pr-4 text-ink">
                                {b.ownerName}
                              </td>
                              <td className="tabular-nums py-3 pr-4 text-right font-mono">
                                {impact ? (
                                  <>
                                    <div className="font-bold text-bull">
                                      {impact}
                                    </div>
                                    <div className="text-xs text-muted">
                                      {formatCompactCurrency(b.totalValueUsd, "USD", locale)}
                                    </div>
                                  </>
                                ) : (
                                  <span className="font-semibold text-bull">
                                    {formatCompactCurrency(b.totalValueUsd, "USD", locale)}
                                  </span>
                                )}
                              </td>
                              <td className="tabular-nums py-3 text-right font-mono text-xs text-muted">
                                {b.filingDate}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Screeners Broadsheet Directory */}
        <section className="space-y-5 sm:space-y-6">
          <div className="kk-double-rule-bottom flex flex-wrap items-baseline justify-between gap-3 pb-3">
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {msg.home.screenersHeading}
            </h2>
            <Link
              href={localizePath("/screen", locale)}
              className="inline-flex min-h-10 items-center font-mono text-xs font-semibold tracking-wider uppercase text-bull hover:underline sm:min-h-0"
            >
              {msg.home.viewAllScreeners} →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {SCREENER_SLUGS.map((slug, idx) => {
              const card = msg.screen.cards[slug];
              return (
                <Link
                  key={slug}
                  href={localizePath(`/screen/${slug}`, locale)}
                  className="block h-full"
                >
                  <article className="group flex h-full flex-col justify-between rounded-md border border-rule bg-surface p-5 transition-all hover:border-bull hover:shadow-md sm:p-6">
                    <div>
                      <div className="flex items-center justify-between border-b border-rule pb-2.5">
                        <span className="font-mono text-xs font-bold tracking-widest text-brass">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className="font-mono text-xs text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-bull"
                          aria-hidden="true"
                        >
                          →
                        </span>
                      </div>
                      <h3 className="mt-3 font-display text-lg font-bold text-ink group-hover:text-bull">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted">
                        {card.description}
                      </p>
                    </div>
                  </article>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Head-to-Head Matchup Tickets */}
        <section className="space-y-4">
          <div className="kk-double-rule-bottom flex flex-wrap items-baseline justify-between gap-3 pb-2.5">
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              {msg.home.compareHeading}
            </h2>
            <Link
              href={localizePath("/compare", locale)}
              className="inline-flex min-h-10 items-center font-mono text-xs font-semibold tracking-wider uppercase text-bull hover:underline sm:min-h-0"
            >
              {msg.home.viewAllComparisons} →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
            {DEFAULT_COMPARE_PAIRS.map(([a, b]) => {
              const [first, second] = a <= b ? [a, b] : [b, a];
              return (
                <Link
                  key={`${first}-${second}`}
                  href={localizePath(`/compare/${first}-vs-${second}`, locale)}
                  className="group flex min-h-11 items-center justify-center gap-2 rounded-md border border-rule bg-surface px-3.5 py-2.5 font-mono text-xs font-bold text-ink transition-colors hover:border-bull hover:bg-bull-bg sm:px-4 sm:text-sm"
                >
                  <span className="group-hover:text-bull">{first}</span>
                  <span className="text-[10px] font-semibold tracking-widest uppercase text-brass">
                    vs
                  </span>
                  <span className="group-hover:text-bull">{second}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
