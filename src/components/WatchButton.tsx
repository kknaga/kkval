"use client";

import { Bookmark } from "lucide-react";
import { useWatchlist } from "@/lib/watchlist";

interface WatchButtonProps {
  ticker: string;
  watchLabel: string;
  watchingLabel: string;
  compact?: boolean;
}

export function WatchButton({
  ticker,
  watchLabel,
  watchingLabel,
  compact = false,
}: WatchButtonProps) {
  const { ready, isWatched, toggle } = useWatchlist();
  const watched = ready && isWatched(ticker);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(ticker);
      }}
      aria-pressed={watched}
      title={watched ? watchingLabel : watchLabel}
      className={`inline-flex items-center gap-1.5 rounded-full border font-mono text-[11px] font-medium transition-colors cursor-pointer ${
        compact ? "px-2.5 py-1" : "px-3 py-1.5"
      } ${
        watched
          ? "border-[var(--accent-bull)] bg-[var(--accent-bull)]/10 text-[var(--accent-bull)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      }`}
    >
      <Bookmark
        className="w-3.5 h-3.5"
        fill={watched ? "currentColor" : "none"}
      />
      {!compact && <span>{watched ? watchingLabel : watchLabel}</span>}
    </button>
  );
}
