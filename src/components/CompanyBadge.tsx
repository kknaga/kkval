const TONE_CLASSES = [
  "bg-[#13261c] text-[#f4eee2] border-[#b8892c]/60",
  "bg-[#1e293b] text-[#f4eee2] border-[#94a3b8]/50",
  "bg-[#2c1f14] text-[#f4eee2] border-[#c89b3c]/60",
  "bg-[#2d1619] text-[#f4eee2] border-[#c26d72]/55",
  "bg-[#182628] text-[#f4eee2] border-[#6ea89e]/50",
  "bg-[#24211c] text-[#f4eee2] border-[#b89f6d]/55",
] as const;

function hashIndex(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % TONE_CLASSES.length;
}

const BADGE_SIZE_STYLES = {
  md: "h-12 w-12 rounded-md text-xs",
  lg: "h-16 w-16 rounded-lg text-sm",
  responsive:
    "h-11 w-11 rounded-md text-[11px] sm:h-16 sm:w-16 sm:rounded-lg sm:text-sm",
} as const;

export function CompanyBadge({
  ticker,
  size = "md",
}: {
  ticker: string;
  size?: keyof typeof BADGE_SIZE_STYLES;
}) {
  const toneClass = TONE_CLASSES[hashIndex(ticker)];
  const clean = ticker.trim().toUpperCase().slice(0, 5);

  return (
    <div
      aria-hidden="true"
      className={`kk-split-flap ${BADGE_SIZE_STYLES[size]} ${toneClass} flex shrink-0 items-center justify-center border font-mono font-bold tracking-wider shadow-xs select-none`}
    >
      <span className="relative z-10">{clean}</span>
    </div>
  );
}
