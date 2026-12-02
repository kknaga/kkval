import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Page Not Found | kkval.com",
  description: "The requested page could not be found.",
};

export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-20 text-center text-ink font-sans antialiased">
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <div className="rounded border border-brass-line/50 bg-board px-3.5 py-1 font-mono text-xs font-bold tracking-widest text-[#e7c473]">
            404
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink sm:text-4xl">
            Ticker or page not found
          </h1>
          <p className="mt-2 text-sm text-muted">
            That symbol wasn&apos;t found or the page does not exist.
          </p>
          <Link
            href="/"
            className="mt-6 font-mono text-xs font-semibold tracking-wider uppercase text-bull hover:underline"
          >
            ← Back to kkval.com
          </Link>
        </div>
      </body>
    </html>
  );
}
