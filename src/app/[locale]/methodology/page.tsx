import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { normalizeLocaleSlug } from "@/lib/i18n/locales";
import { getMessages } from "@/lib/i18n/messages";
import { buildAbsoluteLocaleAlternates, buildSocialMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale) ?? "en";
  const msg = getMessages(locale);
  const title = msg.meta.methodologyTitle;
  const description = msg.meta.siteDescription;
  const alternates = buildAbsoluteLocaleAlternates("/methodology", locale);

  return {
    title,
    description,
    alternates,
    ...buildSocialMetadata({
      title,
      description,
      url: alternates.canonical,
      locale,
    }),
  };
}

export default async function MethodologyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocaleSlug(rawLocale);
  if (!locale) notFound();
  const msg = getMessages(locale);

  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-8 text-sm leading-relaxed text-ink sm:px-6 sm:py-12 [&_code]:rounded [&_code]:border [&_code]:border-rule [&_code]:bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs">
      <header className="kk-double-rule-bottom space-y-2 pb-5">
        <p className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-brass">
          {msg.nav.subtitle}
        </p>
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          {msg.nav.methodology}
        </h1>
      </header>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-ink">
          1. Cash Runway &amp; Total Liquidity
        </h2>
        <p className="text-muted">
          When you look at a company that is still spending more cash than it
          brings in, the most urgent question is simple:{" "}
          <strong className="text-ink">how long can it last before needing new money?</strong>
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          <li>
            <strong className="text-ink">Total Liquidity:</strong> Cash and
            cash equivalents plus short-term marketable investments. If a
            company reports only cash and equivalents, the metric notes that
            clearly.
          </li>
          <li>
            <strong className="text-ink">Cash Runway (Months):</strong>{" "}
            <code>Total Liquidity / (|Trailing-12M Operating Cash Burn| / 12)</code>{" "}
            when operating cash flow over the last four quarters is negative.
            Businesses generating positive operating cash flow are marked
            cash-flow positive.
          </li>
        </ul>
      </section>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-ink">
          2. Free Cash Flow &amp; Standalone Quarters
        </h2>
        <p className="text-muted">
          Many companies report year-to-date cash flows (3M, 6M, 9M, 12M). To
          show clean quarter-by-quarter performance, standalone quarters are
          isolated as <code>Q2 = 6M - Q1</code>, <code>Q3 = 9M - 6M</code>, and{" "}
          <code>Q4 = FY - 9M</code>. Free Cash Flow equals Operating Cash Flow
          minus Capital Expenditures.
        </p>
      </section>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-ink">
          3. Share Dilution, Stock Splits &amp; Offering Alerts
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          <li>
            <strong className="text-ink">Split-Adjusted History:</strong>{" "}
            Historical share counts are normalized for forward and reverse stock
            splits so multi-year dilution trends stay apples-to-apples.
          </li>
          <li>
            <strong className="text-ink">1Y Share Dilution &amp; Offerings:</strong>{" "}
            Year-over-year percentage change in common shares outstanding is
            paired with a 12-month count of equity-offering or shelf notices.
            Sudden drops of 40% or more are flagged as possible reverse stock
            splits rather than buybacks.
          </li>
        </ul>
      </section>

      <section className="space-y-2 rounded-md border border-rule bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-ink">
          4. Insider Conviction &amp; Sector Rules
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          <li>
            <strong className="text-ink">Open-Market Insider Trades:</strong>{" "}
            Routine stock grants and option exercises are separated from true
            open-market purchases and sales so you can see when executives put
            their own money on the line.
          </li>
          <li>
            <strong className="text-ink">Sector Exceptions:</strong> Banks,
            financial institutions, and blank-check entities carry deposits and
            capital structures where standard operating cash-runway and
            debt-to-cash ratios do not apply.
          </li>
        </ul>
      </section>
    </article>
  );
}
