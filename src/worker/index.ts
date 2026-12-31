import "dotenv/config";
import { and, eq, gte } from "drizzle-orm";
import { closeDb, db } from "@/db";
import { ingestionRuns } from "@/db/schema";
import { isTransientPgError, withTransientPgRetry } from "@/db/transient-pg-error";
import {
  runBulkIngestion,
  runDailyForm4Ingestion,
  runQuarterly13fIngestion,
} from "./ingest";

let running = false;
let shuttingDown = false;
let lastRunDate = "";

function getEasternDateHour(): { ymd: string; hour: number; dayOfWeek: number } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const ymd = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number.parseInt(parts.hour ?? "0", 10);
  const dayOfWeek = parts.weekday === "Sun" ? 0 : 1;
  return { ymd, hour, dayOfWeek };
}

async function hasCompletedRecently(jobType: string, hours: number): Promise<boolean> {
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  const [row] = await withTransientPgRetry(`check-${jobType}`, () =>
    db
      .select({ id: ingestionRuns.id })
      .from(ingestionRuns)
      .where(
        and(
          eq(ingestionRuns.jobType, jobType),
          eq(ingestionRuns.status, "completed"),
          gte(ingestionRuns.completedAt, cutoff),
        ),
      )
      .limit(1),
  );
  return Boolean(row);
}

async function tick() {
  if (running || shuttingDown) return;
  const { ymd, hour, dayOfWeek } = getEasternDateHour();
  // Run nightly at or after 04:00 ET (after SEC 3am ET bulk ZIP rebuild)
  if (hour < 4 || lastRunDate === ymd) return;

  running = true;
  console.log(`[kkval-worker] Checking nightly SEC pipeline for ${ymd}...`);

  let allSucceeded = true;
  try {
    const bulkDone = await hasCompletedRecently("bulk", 18);
    if (bulkDone) {
      console.log("[kkval-worker] Skipping bulk ingestion (completed within 18h).");
    } else {
      try {
        await withTransientPgRetry("bulk-ingestion", () => runBulkIngestion());
      } catch (err) {
        allSucceeded = false;
        console.error("[kkval-worker] Bulk ingestion failed:", err);
      }
    }

    const form4Done = await hasCompletedRecently("form4", 18);
    if (form4Done) {
      console.log("[kkval-worker] Skipping Form 4 ingestion (completed within 18h).");
    } else {
      try {
        await withTransientPgRetry("form4-ingestion", () => runDailyForm4Ingestion(3));
      } catch (err) {
        allSucceeded = false;
        console.error("[kkval-worker] Daily Form 4 ingestion failed:", err);
      }
    }

    if (dayOfWeek === 0) {
      const f13Done = await hasCompletedRecently("13f", 24 * 6);
      if (f13Done) {
        console.log("[kkval-worker] Skipping quarterly 13F ingestion (completed within 6d).");
      } else {
        try {
          await withTransientPgRetry("13f-ingestion", () => runQuarterly13fIngestion());
        } catch (err) {
          allSucceeded = false;
          console.error("[kkval-worker] Quarterly 13F ingestion failed:", err);
        }
      }
    }

    if (allSucceeded) {
      lastRunDate = ymd;
      console.log(`[kkval-worker] Nightly SEC pipeline finished for ${ymd}.`);
    } else {
      console.warn(`[kkval-worker] Nightly SEC pipeline finished with errors for ${ymd}; will retry remaining stages.`);
    }
  } catch (err) {
    if (isTransientPgError(err)) {
      console.warn("[kkval-worker] Transient DB error during tick; will retry next interval:", err);
    } else {
      console.error("[kkval-worker] Unexpected tick error:", err);
    }
  } finally {
    running = false;
  }
}

async function main() {
  console.log("[kkval-worker] Scheduler started (nightly refresh at 04:00 ET).");
  // Check once on startup after a brief delay so DB-checkpointed stages resume without waiting 5m
  setTimeout(() => {
    void tick();
  }, 5_000);
  const timer = setInterval(() => {
    void tick();
  }, 5 * 60 * 1000);

  const shutdown = async () => {
    shuttingDown = true;
    clearInterval(timer);
    await closeDb();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[kkval-worker] Fatal error:", err);
  process.exit(1);
});
