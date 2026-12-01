import Link from "next/link";
import { TickerSearch } from "@/components/TickerSearch";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center sm:px-6">
      <div className="rounded border border-brass-line/50 bg-board px-3.5 py-1 font-mono text-xs font-bold tracking-widest text-[#e7c473]">
        404
      </div>
      <h1 className="mt-4 font-display text-3xl font-bold text-ink sm:text-4xl">
        Ticker or page not found
      </h1>
      <p className="mt-2 text-sm text-muted">
        That symbol wasn&apos;t found or the page does not exist. Look up any
        US-listed stock below.
      </p>

      <div className="mt-6 w-full">
        <TickerSearch
          locale="en"
          placeholder="Type any US ticker or company (e.g. AAPL, NVDA, RGTI)..."
          buttonLabel="Look Up"
        />
      </div>

      <Link
        href="/"
        className="mt-6 font-mono text-xs font-semibold tracking-wider uppercase text-bull hover:underline"
      >
        ← Back to kkval.com
      </Link>
    </div>
  );
}
