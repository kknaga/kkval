"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { localizePath } from "@/lib/i18n/locales";
import { useWatchlist } from "@/lib/watchlist";
import type { RiskFeedMessages } from "@/lib/risk-feed/messages";
import type { RiskFeedRow } from "@/lib/queries/risk-feed";
import { RiskFeedTable } from "@/components/risk-feed/RiskFeedTable";

interface WatchlistClientProps {
  locale: string;
  messages: RiskFeedMessages;
}

export function WatchlistClient({ locale, messages }: WatchlistClientProps) {
  const { tickers, ready } = useWatchlist();
  const tickersKey = tickers.join(",");
  const [fetchState, setFetchState] = useState<{
    key: string;
    rows: RiskFeedRow[];
  }>({ key: "", rows: [] });

  useEffect(() => {
    if (!ready || !tickersKey) return;

    const controller = new AbortController();
    fetch(`/api/risk-feed?tickers=${encodeURIComponent(tickersKey)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.rows)) {
          setFetchState({ key: tickersKey, rows: data.rows });
        }
      })
      .catch(() => {
        // Ignore aborts
      });

    return () => controller.abort();
  }, [ready, tickersKey]);

  if (!ready) {
    return (
      <div className="py-12 text-sm text-[var(--text-muted)]">
        {messages.filters.loading}
      </div>
    );
  }

  if (tickers.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
        <h2 className="font-display text-xl text-[var(--text-primary)]">
          {messages.watchlist.emptyTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
          {messages.watchlist.emptyBody}
        </p>
        <Link
          href={localizePath("/", locale)}
          className="mt-6 inline-flex items-center rounded-md border border-[var(--border-strong)] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-medium text-[var(--bg-surface)] hover:opacity-90"
        >
          {messages.watchlist.browseFeed}
        </Link>
      </div>
    );
  }

  const loading = fetchState.key !== tickersKey;
  const rows = loading ? [] : fetchState.rows;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span className="font-mono">
          {messages.watchlist.countLabel.replace(
            "{count}",
            String(tickers.length),
          )}
        </span>
        <span>{messages.watchlist.localOnlyNote}</span>
      </div>

      {loading && rows.length === 0 ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center text-sm text-[var(--text-muted)]">
          {messages.filters.loading}
        </div>
      ) : (
        <RiskFeedTable
          locale={locale}
          rows={rows}
          messages={messages}
          showFilingColumns={false}
        />
      )}
    </div>
  );
}
