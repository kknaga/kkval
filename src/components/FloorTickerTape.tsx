"use client";

import { useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";

export interface FloorTapeItem {
  ticker: string;
  metric: string;
  tone: "bull" | "bear" | "brass";
  href: string;
}

interface FloorTickerTapeProps {
  items: FloorTapeItem[];
  label: string;
  pauseLabel: string;
  playLabel: string;
}

const TONE_INDICATOR: Record<
  FloorTapeItem["tone"],
  { symbol: string; colorClass: string }
> = {
  bull: { symbol: "▲", colorClass: "market-tape-up" },
  bear: { symbol: "▼", colorClass: "market-tape-down" },
  brass: { symbol: "◆", colorClass: "text-[#e7c473]" },
};

export function FloorTickerTape({
  items,
  label,
  pauseLabel,
  playLabel,
}: FloorTickerTapeProps) {
  const [paused, setPaused] = useState(false);

  if (items.length === 0) return null;

  const renderSegment = (copyKey: string, ariaHidden?: boolean) => (
    <div
      key={copyKey}
      aria-hidden={ariaHidden}
      className="flex shrink-0 items-center"
    >
      {items.map((item, idx) => {
        const indicator = TONE_INDICATOR[item.tone];
        return (
          <Link
            key={`${copyKey}-${item.ticker}-${idx}`}
            href={item.href}
            tabIndex={ariaHidden ? -1 : undefined}
            className="group inline-flex items-center gap-2 border-r border-white/10 px-4 py-2 text-xs transition-colors hover:bg-white/5"
          >
            <span className="font-mono font-bold tracking-wide text-board-ink group-hover:text-[#e7c473]">
              {item.ticker}
            </span>
            <span
              className={`font-mono text-[10px] leading-none ${indicator.colorClass}`}
              aria-hidden="true"
            >
              {indicator.symbol}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-board-ink/80">
              {item.metric}
            </span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <section
      aria-label={label}
      data-paused={paused ? "true" : "false"}
      className="kk-ticker-shell relative border-b border-brass-line/45 bg-board text-board-ink"
    >
      <div className="mx-auto flex max-w-7xl items-center">
        <div className="hidden shrink-0 items-center gap-2 border-r border-brass-line/35 bg-black/20 px-3.5 py-2 sm:flex">
          <span
            className="h-1.5 w-1.5 rotate-45 bg-[#dfb55c]"
            aria-hidden="true"
          />
          <span className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-[#e7c473]">
            {label}
          </span>
        </div>

        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className="kk-ticker-track">
            {renderSegment("primary")}
            {renderSegment("clone", true)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPaused((prev) => !prev)}
          aria-label={paused ? playLabel : pauseLabel}
          title={paused ? playLabel : pauseLabel}
          className="inline-flex h-8 w-10 shrink-0 items-center justify-center border-l border-brass-line/35 bg-black/20 text-[#e7c473] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#e7c473]"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </section>
  );
}
