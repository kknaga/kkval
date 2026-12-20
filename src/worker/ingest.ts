import fs from "node:fs";
import path from "node:path";
import yauzl from "yauzl";
import { desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  companies,
  cusipMap,
  companyHealthSnapshots,
  financialPeriods,
  ingestionRuns,
  insiderTransactions,
  institutionalHoldings,
  recentFilings,
} from "@/db/schema";
import {
  discoverLatestDera13fZipUrl,
  downloadFileIfStale,
  fetchCompanyFacts,
  fetchCompanyTickersExchange,
  fetchDailyFormIndex,
  fetchForm4Xml,
  fetchRecentDailyFormIndexUrls,
  fetchSecText,
  fetchSubmissions,
  type SecCompanyFactsJson,
  type SecSubmissionsJson,
  type SecTickerExchangeRow,
} from "@/lib/sec/client";
import {
  chooseCanonicalTicker,
  extractRecentFilings,
  getInsiderStats90d,
  getTopInstitutionalCount,
  upsertCompanyAndHealth,
} from "@/lib/sec/company-upsert";
import { normalizeCompanyFacts } from "@/lib/sec/xbrl-normalizer";
import { computeHealthSnapshot } from "@/lib/health/compute";
import {
  parseDailyFormIndexForForm4,
  parseForm4Xml,
} from "@/lib/sec/form4";
import { parseDera13fZip } from "@/lib/sec/form13f";
import { resolveCusipsViaOpenFigi } from "@/lib/sec/cusip";
import { refreshFxRates } from "@/lib/sec/fx";

export const SAMPLE_TICKERS = [
  // Large-cap benchmarks (including 2-letter tickers that share codes with locales)
  "AAPL",
  "MSFT",
  "NVDA",
  "AMZN",
  "META",
  "TSLA",
  "GOOGL",
  "KO",
  "DE",
  "ES",
  // Popular small/mid-cap retail & cash-burn names
  "RGTI",
  "PLUG",
  "SOUN",
  "BBAI",
  "IONQ",
  "QBTS",
  "DNA",
  "CLOV",
  "OPEN",
  "LCID",
  "RIVN",
  "MARA",
  "RIOT",
  "PLTR",
  "HIMS",
  "CVEO",
  "ERII",
  "TWFG",
  // Foreign ADRs (IFRS & non-USD)
  "NVO",
  "BABA",
  "ASML",
  "TSM",
  "NIO",
  // Bank & SPAC edge cases
  "JPM",
  "CBNA",
  "WLCO",
];

function getCacheDir(): string {
  return process.env.SEC_CACHE_DIR?.trim() || path.join(process.cwd(), "data/sec-cache");
}

export async function runSampleIngestion(
  tickers: string[] = SAMPLE_TICKERS,
): Promise<{ processed: number; indexable: number; errors: number }> {
  const [run] = await db
    .insert(ingestionRuns)
    .values({ jobType: "sample", status: "running" })
    .returning({ id: ingestionRuns.id });

  const fxRates = await refreshFxRates();
  const allRows = await fetchCompanyTickersExchange();
  const byTicker = new Map<string, SecTickerExchangeRow>();
  for (const r of allRows) {
    if (!byTicker.has(r.ticker)) byTicker.set(r.ticker, r);
  }

  let processed = 0;
  let indexable = 0;
  let errors = 0;

  for (const rawTicker of tickers) {
    const ticker = rawTicker.toUpperCase();
    const row = byTicker.get(ticker);
    if (!row) {
      console.warn(`[ingest:sample] Ticker not found in SEC list: ${ticker}`);
      errors++;
      continue;
    }
    try {
      const [sub, facts] = await Promise.all([
        fetchSubmissions(row.cik),
        fetchCompanyFacts(row.cik),
      ]);
      if (!sub) {
        errors++;
        continue;
      }
      const { isIndexable: isIdx } = await upsertCompanyAndHealth({
        tickerRow: row,
        submissions: sub,
        facts,
        fxRates,
        fetchForm4s: true,
      });
      processed++;
      if (isIdx) indexable++;
      console.log(
        `[ingest:sample] ${ticker} (${row.cik}) -> indexable=${isIdx}`,
      );
    } catch (err) {
      errors++;
      console.error(`[ingest:sample] Error processing ${ticker}:`, err);
    }
  }

  await db
    .update(ingestionRuns)
    .set({
      status: "completed",
      processedCount: processed,
      errorCount: errors,
      detailsJson: { indexable, sampleSize: tickers.length },
      completedAt: new Date(),
    })
    .where(eq(ingestionRuns.id, run.id));

  return { processed, indexable, errors };
}

async function streamZipJsonEntries(
  zipPath: string,
  allowedCiks: Set<string>,
  onEntry: (cik: string, jsonText: string) => Promise<void>,
): Promise<{ processed: number; errors: number }> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) {
        reject(err ?? new Error(`Cannot open ZIP ${zipPath}`));
        return;
      }
      let processed = 0;
      let errors = 0;

      zipfile.readEntry();
      zipfile.on("entry", (entry) => {
        const match = /CIK(\d{10})\.json$/i.exec(entry.fileName);
        if (!match || !allowedCiks.has(match[1])) {
          zipfile.readEntry();
          return;
        }
        const cik = match[1];
        zipfile.openReadStream(entry, (streamErr, readStream) => {
          if (streamErr || !readStream) {
            errors++;
            zipfile.readEntry();
            return;
          }
          const chunks: Buffer[] = [];
          readStream.on("data", (c: Buffer) => chunks.push(c));
          readStream.on("end", async () => {
            try {
              const txt = Buffer.concat(chunks).toString("utf8");
              await onEntry(cik, txt);
              processed++;
            } catch {
              errors++;
            }
            zipfile.readEntry();
          });
          readStream.on("error", () => {
            errors++;
            zipfile.readEntry();
          });
        });
      });

      zipfile.on("end", () => resolve({ processed, errors }));
      zipfile.on("error", reject);
    });
  });
}

export async function runBulkIngestion(): Promise<{
  processed: number;
  errors: number;
}> {
  const [run] = await db
    .insert(ingestionRuns)
    .values({ jobType: "bulk", status: "running" })
    .returning({ id: ingestionRuns.id });

  try {
    const cacheDir = getCacheDir();
    const fxRates = await refreshFxRates();
    const tickerRows = await fetchCompanyTickersExchange();

    // Deduplicate by CIK (keeping primary non-warrant ticker)
    const byCik = new Map<string, SecTickerExchangeRow>();
    for (const r of tickerRows) {
      const existing = byCik.get(r.cik);
      if (!existing) {
        byCik.set(r.cik, r);
      } else {
        const chosen = chooseCanonicalTicker(
          [existing.ticker, r.ticker],
          existing.ticker,
        );
        if (chosen === r.ticker) byCik.set(r.cik, r);
      }
    }
    const trackedCiks = new Set(byCik.keys());

    console.log(
      `[ingest:bulk] Downloading submissions.zip & companyfacts.zip...`,
    );
    const [subZipPath, factsZipPath] = await Promise.all([
      downloadFileIfStale(
        "https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip",
        path.join(cacheDir, "submissions.zip"),
        20,
      ),
      downloadFileIfStale(
        "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip",
        path.join(cacheDir, "companyfacts.zip"),
        20,
      ),
    ]);

    // Pass 1: Stream submissions.zip -> upsert companies & recent filings
    console.log(
      `[ingest:bulk] Streaming submissions.zip for ${trackedCiks.size} CIKs...`,
    );
    const subStats = await streamZipJsonEntries(
      subZipPath,
      trackedCiks,
      async (cik, jsonText) => {
        const sub = JSON.parse(jsonText) as SecSubmissionsJson;
        const row = byCik.get(cik)!;
        const allTickers = Array.from(
          new Set(
            [row.ticker, ...(sub.tickers ?? [])]
              .map((t) => t.toUpperCase())
              .filter(Boolean),
          ),
        );
        const canonicalTicker = chooseCanonicalTicker(allTickers, row.ticker);
        const { filings, lastFilingDate } = extractRecentFilings(cik, sub);

        await db
          .insert(companies)
          .values({
            cik,
            ticker: canonicalTicker,
            allTickers,
            name: sub.name || row.name,
            exchange: row.exchange ?? sub.exchanges?.[0] ?? null,
            sic: sub.sic || null,
            sicDescription: sub.sicDescription || null,
            entityClass: "operating",
            filerCategory: sub.category || null,
            fiscalYearEnd: sub.fiscalYearEnd || null,
            stateOfIncorporation: sub.stateOfIncorporation || null,
            reportingCurrency: "USD",
            isIndexable: false,
            periodsCount: 0,
            lastFilingDate,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: companies.cik,
            set: {
              ticker: canonicalTicker,
              allTickers,
              name: sub.name || row.name,
              exchange: row.exchange ?? sub.exchanges?.[0] ?? null,
              sic: sub.sic || null,
              sicDescription: sub.sicDescription || null,
              filerCategory: sub.category || null,
              fiscalYearEnd: sub.fiscalYearEnd || null,
              stateOfIncorporation: sub.stateOfIncorporation || null,
              lastFilingDate,
              updatedAt: new Date(),
            },
          });

        if (filings.length > 0) {
          await db
            .insert(recentFilings)
            .values(filings)
            .onConflictDoUpdate({
              target: recentFilings.accn,
              set: {
                reportDate: sql`excluded.report_date`,
                primaryDocument: sql`excluded.primary_document`,
                description: sql`excluded.description`,
                isDilutionFiling: sql`excluded.is_dilution_filing`,
              },
            });
        }
      },
    );

    // Pass 2: Stream companyfacts.zip -> normalize & compute health snapshots
    console.log(`[ingest:bulk] Streaming companyfacts.zip...`);
    const factsStats = await streamZipJsonEntries(
      factsZipPath,
      trackedCiks,
      async (cik, jsonText) => {
        const facts = JSON.parse(jsonText) as SecCompanyFactsJson;
        const row = byCik.get(cik)!;
        const [comp] = await db
          .select()
          .from(companies)
          .where(eq(companies.cik, cik))
          .limit(1);
        if (!comp) return;

        const normalized = normalizeCompanyFacts(facts);
        const allPeriods = [...normalized.annual, ...normalized.quarterly];
        await db.transaction(async (tx) => {
          await tx
            .delete(financialPeriods)
            .where(eq(financialPeriods.cik, cik));
          if (allPeriods.length > 0) {
            await tx
              .insert(financialPeriods)
              .values(allPeriods.map((p) => ({ cik, ...p })));
          }
        });

        const cutoff12m = new Date(Date.now() - 365 * 86_400_000)
          .toISOString()
          .slice(0, 10);
        const recentRows = await db
          .select({
            accn: recentFilings.accn,
            form: recentFilings.form,
            filingDate: recentFilings.filingDate,
            primaryDocument: recentFilings.primaryDocument,
            description: recentFilings.description,
            isDilutionFiling: recentFilings.isDilutionFiling,
          })
          .from(recentFilings)
          .where(eq(recentFilings.cik, cik))
          .orderBy(desc(recentFilings.filingDate));

        const forms = Array.from(new Set(recentRows.map((r) => r.form)));
        const offeringFilings12m = recentRows.filter(
          (r) => r.isDilutionFiling && r.filingDate >= cutoff12m,
        ).length;
        const latestEarningsRow = recentRows.find(
          (r) =>
            (r.form === "8-K" || r.form === "8-K/A") &&
            Boolean(r.description?.includes("Item 2.02")),
        );
        const latestEarnings8k = latestEarningsRow
          ? {
              filingDate: latestEarningsRow.filingDate,
              accn: latestEarningsRow.accn,
              primaryDocument: latestEarningsRow.primaryDocument,
            }
          : null;

        const [insiderStats, instCount] = await Promise.all([
          getInsiderStats90d(cik),
          getTopInstitutionalCount(cik),
        ]);

        const health = computeHealthSnapshot({
          cik,
          ticker: comp.ticker,
          name: comp.name || row.name,
          sic: comp.sic,
          taxonomies: normalized.taxonomies,
          forms,
          currency: normalized.currency,
          fxRatePerUsd:
            normalized.currency === "USD"
              ? 1
              : (fxRates.get(normalized.currency) ?? null),
          annual: normalized.annual,
          quarterly: normalized.quarterly,
          detectedSplits: normalized.detectedSplits,
          latestEarnings8k,
          offeringFilings12m,
          insiderBuyCount90d: insiderStats.buyCount,
          insiderSellCount90d: insiderStats.sellCount,
          insiderNetBuy90dUsd: insiderStats.netBuyUsd,
          topInstitutionalCount: instCount,
        });

        await db
          .update(companies)
          .set({
            entityClass: health.entityClass,
            reportingCurrency: normalized.currency,
            periodsCount: allPeriods.length,
            isIndexable: health.isIndexable,
            updatedAt: new Date(),
          })
          .where(eq(companies.cik, cik));

        await db
          .insert(companyHealthSnapshots)
          .values({
            cik,
            verdict: health.verdict,
            cashRunwayMonths: health.cashRunwayMonths,
            isCashFlowPositive: health.isCashFlowPositive,
            quarterlyBurnNative: health.quarterlyBurnNative,
            quarterlyBurnUsd: health.quarterlyBurnUsd,
            totalLiquidityNative: health.totalLiquidityNative,
            totalLiquidityUsd: health.totalLiquidityUsd,
            shareDilution1yPct: health.shareDilution1yPct,
            shareDilution3yPct: health.shareDilution3yPct,
            possibleReverseSplit: health.possibleReverseSplit,
            debtToCashRatio: health.debtToCashRatio,
            netCashUsd: health.netCashUsd,
            fcfTtmNative: health.fcfTtmNative,
            fcfTtmUsd: health.fcfTtmUsd,
            revenueTtmNative: health.revenueTtmNative,
            revenueTtmUsd: health.revenueTtmUsd,
            revenueGrowthYoyPct: health.revenueGrowthYoyPct,
            netMarginPct: health.netMarginPct,
            operatingMarginPct: health.operatingMarginPct,
            marginTrend: health.marginTrend,
            offeringFilings12m: health.offeringFilings12m,
            insiderNetBuy90dUsd: health.insiderNetBuy90dUsd,
            insiderBuyCount90d: health.insiderBuyCount90d,
            insiderSellCount90d: health.insiderSellCount90d,
            topInstitutionalCount: health.topInstitutionalCount,
            warningsJson: health.warningsJson,
            summaryDataJson: health.summaryDataJson,
            computedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: companyHealthSnapshots.cik,
            set: {
              verdict: health.verdict,
              cashRunwayMonths: health.cashRunwayMonths,
              isCashFlowPositive: health.isCashFlowPositive,
              quarterlyBurnNative: health.quarterlyBurnNative,
              quarterlyBurnUsd: health.quarterlyBurnUsd,
              totalLiquidityNative: health.totalLiquidityNative,
              totalLiquidityUsd: health.totalLiquidityUsd,
              shareDilution1yPct: health.shareDilution1yPct,
              shareDilution3yPct: health.shareDilution3yPct,
              possibleReverseSplit: health.possibleReverseSplit,
              debtToCashRatio: health.debtToCashRatio,
              netCashUsd: health.netCashUsd,
              fcfTtmNative: health.fcfTtmNative,
              fcfTtmUsd: health.fcfTtmUsd,
              revenueTtmNative: health.revenueTtmNative,
              revenueTtmUsd: health.revenueTtmUsd,
              revenueGrowthYoyPct: health.revenueGrowthYoyPct,
              netMarginPct: health.netMarginPct,
              operatingMarginPct: health.operatingMarginPct,
              marginTrend: health.marginTrend,
              offeringFilings12m: health.offeringFilings12m,
              insiderNetBuy90dUsd: health.insiderNetBuy90dUsd,
              insiderBuyCount90d: health.insiderBuyCount90d,
              insiderSellCount90d: health.insiderSellCount90d,
              topInstitutionalCount: health.topInstitutionalCount,
              warningsJson: health.warningsJson,
              summaryDataJson: health.summaryDataJson,
              computedAt: new Date(),
            },
          });
      },
    );

    await db
      .update(ingestionRuns)
      .set({
        status: "completed",
        processedCount: factsStats.processed,
        errorCount: subStats.errors + factsStats.errors,
        detailsJson: { subProcessed: subStats.processed },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));

    return {
      processed: factsStats.processed,
      errors: subStats.errors + factsStats.errors,
    };
  } catch (err) {
    await db
      .update(ingestionRuns)
      .set({
        status: "failed",
        detailsJson: { error: err instanceof Error ? err.message : String(err) },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));
    throw err;
  }
}

export async function runDailyForm4Ingestion(
  lookbackDays = 3,
): Promise<{ fetched: number }> {
  const [run] = await db
    .insert(ingestionRuns)
    .values({ jobType: "form4", status: "running" })
    .returning({ id: ingestionRuns.id });

  try {
    const trackedRows = await db.select({ cik: companies.cik }).from(companies);
    const trackedCiks = new Set(trackedRows.map((r) => r.cik));
    if (trackedCiks.size === 0) {
      await db
        .update(ingestionRuns)
        .set({
          status: "completed",
          processedCount: 0,
          errorCount: 0,
          completedAt: new Date(),
        })
        .where(eq(ingestionRuns.id, run.id));
      return { fetched: 0 };
    }

    const indexUrls = await fetchRecentDailyFormIndexUrls(lookbackDays);
    const indexTexts: string[] = [];

    if (indexUrls.length > 0) {
      for (const url of indexUrls) {
        const txt = await fetchSecText(url).catch(() => null);
        if (txt) indexTexts.push(txt);
      }
    } else {
      for (let d = 0; d < lookbackDays; d++) {
        const dt = new Date(Date.now() - d * 86_400_000);
        const ymd = dt.toISOString().slice(0, 10).replace(/-/g, "");
        const idxText = await fetchDailyFormIndex(ymd).catch(() => null);
        if (idxText) indexTexts.push(idxText);
      }
    }

    let fetched = 0;
    let errors = 0;
    const subCache = new Map<string, SecSubmissionsJson | null>();
    const touchedCiks = new Set<string>();

    for (const idxText of indexTexts) {
      const form4Rows = parseDailyFormIndexForForm4(idxText).filter((r) =>
        trackedCiks.has(r.cik),
      );
      for (const row of form4Rows) {
        try {
          let sub = subCache.get(row.cik);
          if (sub === undefined) {
            sub = await fetchSubmissions(row.cik);
            subCache.set(row.cik, sub);
          }
          const idx = sub?.filings.recent.accessionNumber.indexOf(row.accn) ?? -1;
          const primaryDoc =
            idx >= 0 ? sub!.filings.recent.primaryDocument[idx] : null;
          if (!primaryDoc) continue;
          const xml = await fetchForm4Xml(row.cik, row.accn, primaryDoc);
          if (!xml) continue;
          const txs = parseForm4Xml(xml, {
            cik: row.cik,
            accn: row.accn,
            filingDate: row.dateFiled,
            primaryDocument: primaryDoc,
          });
          if (txs.length > 0) {
            await db
              .insert(insiderTransactions)
              .values(txs)
              .onConflictDoNothing();
            fetched += txs.length;
            touchedCiks.add(row.cik);
          }
        } catch {
          errors++;
        }
      }
    }

    for (const cik of touchedCiks) {
      const stats = await getInsiderStats90d(cik);
      await db
        .update(companyHealthSnapshots)
        .set({
          insiderBuyCount90d: stats.buyCount,
          insiderSellCount90d: stats.sellCount,
          insiderNetBuy90dUsd: stats.netBuyUsd,
          summaryDataJson: sql`${companyHealthSnapshots.summaryDataJson} || jsonb_build_object(
            'insiderBuyCount90d', ${stats.buyCount}::int,
            'insiderSellCount90d', ${stats.sellCount}::int,
            'insiderNetBuy90dUsd', ${stats.netBuyUsd}::double precision
          )`,
        })
        .where(eq(companyHealthSnapshots.cik, cik));
    }

    await db
      .update(ingestionRuns)
      .set({
        status: "completed",
        processedCount: fetched,
        errorCount: errors,
        detailsJson: {
          indexCount: indexTexts.length,
          snapshotsUpdated: touchedCiks.size,
        },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));

    return { fetched };
  } catch (err) {
    await db
      .update(ingestionRuns)
      .set({
        status: "failed",
        detailsJson: { error: err instanceof Error ? err.message : String(err) },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));
    throw err;
  }
}

export async function runQuarterly13fIngestion(): Promise<{
  holdingsUpserted: number;
}> {
  const [run] = await db
    .insert(ingestionRuns)
    .values({ jobType: "13f", status: "running" })
    .returning({ id: ingestionRuns.id });

  try {
    const zipUrl = await discoverLatestDera13fZipUrl();
    if (!zipUrl) {
      throw new Error("Could not discover DERA 13F ZIP URL");
    }
    const cacheDir = getCacheDir();
    const zipName = path.basename(new URL(zipUrl).pathname);
    const zipPath = await downloadFileIfStale(
      zipUrl,
      path.join(cacheDir, zipName),
      24 * 14,
    );

    // Filter INFOTABLE.tsv by mapped CUSIPs when available to keep memory bounded
    const mappedRows = await db
      .select({ cusip: cusipMap.cusip })
      .from(cusipMap)
      .where(isNotNull(cusipMap.cik));
    const mappedSet = new Set(
      mappedRows.map((r) => r.cusip.toUpperCase()).filter(Boolean),
    );
    const trackedCusips = mappedSet.size > 100 ? mappedSet : new Set<string>();
    console.log(
      `[ingest:13f] Parsing ${zipName} (trackedCusips=${trackedCusips.size})...`,
    );

    const allRows = await parseDera13fZip(zipPath, trackedCusips);
    const uniqueCusips = Array.from(new Set(allRows.map((r) => r.cusip)));
    const cusipToCompany = await resolveCusipsViaOpenFigi(uniqueCusips);

    // Group top 30 holdings per company by value
    const byCik = new Map<string, typeof allRows>();
    for (const r of allRows) {
      const mapped = cusipToCompany.get(r.cusip);
      if (!mapped?.cik) continue;
      const arr = byCik.get(mapped.cik) ?? [];
      arr.push(r);
      byCik.set(mapped.cik, arr);
    }

    let holdingsUpserted = 0;
    for (const [cik, list] of byCik.entries()) {
      const top = list
        .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
        .slice(0, 30);
      for (const h of top) {
        await db
          .insert(institutionalHoldings)
          .values({
            cik,
            quarterEnd: h.quarterEnd,
            managerCik: h.managerCik,
            managerName: h.managerName,
            cusip: h.cusip,
            shares: h.shares,
            valueUsd: h.valueUsd,
            putCall: h.putCall,
            filingAccn: h.filingAccn,
          })
          .onConflictDoNothing();
        holdingsUpserted++;
      }
    }

    await db
      .update(ingestionRuns)
      .set({
        status: "completed",
        processedCount: holdingsUpserted,
        errorCount: 0,
        detailsJson: {
          zipName,
          trackedCusips: trackedCusips.size,
          parsedRows: allRows.length,
        },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));

    // Ensure cache dir exists for future runs
    fs.mkdirSync(cacheDir, { recursive: true });
    return { holdingsUpserted };
  } catch (err) {
    await db
      .update(ingestionRuns)
      .set({
        status: "failed",
        errorCount: 1,
        detailsJson: {
          error: err instanceof Error ? err.message : String(err),
        },
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, run.id));
    throw err;
  }
}
