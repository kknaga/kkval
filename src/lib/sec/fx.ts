import { db } from "@/db";
import { fxRates } from "@/db/schema";

const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  DKK: 6.85,
  CNY: 6.7,
  RMB: 6.7,
  GBP: 0.78,
  CAD: 1.43,
  JPY: 161,
  CHF: 0.86,
  AUD: 1.52,
  HKD: 7.83,
  ILS: 3.28,
  KRW: 1322,
  TWD: 33.1,
  SEK: 10.4,
  NOK: 9.81,
  BRL: 5.71,
  MXN: 19.8,
  ARS: 1628,
  CLP: 1024,
  COP: 3511,
  PEN: 3.48,
  KZT: 467,
  VND: 26044,
  SGD: 1.29,
  ZAR: 17.4,
  INR: 92.8,
  TRY: 51.1,
  IDR: 18382,
  MYR: 4.15,
  PHP: 64.1,
  PLN: 4.11,
  CZK: 22.5,
  HUF: 339,
  RON: 4.93,
  NZD: 1.85,
  ISK: 126,
  THB: 34.5,
  AED: 3.67,
  SAR: 3.75,
  QAR: 3.64,
  EGP: 50,
  NGN: 1550,
  PKR: 278,
  UYU: 43,
  UAH: 41.5,
  GEL: 2.75,
  BGN: 1.8,
  RSD: 108,
};

export async function refreshFxRates(): Promise<Map<string, number>> {
  const rates = new Map<string, number>(Object.entries(FALLBACK_RATES));
  let asOfDate = new Date().toISOString().slice(0, 10);

  // 1. Broad global currency coverage (ARS, CLP, COP, PEN, KZT, VND, TWD, etc.)
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json.time_last_update_utc) {
        const parsed = Date.parse(json.time_last_update_utc);
        if (Number.isFinite(parsed)) {
          asOfDate = new Date(parsed).toISOString().slice(0, 10);
        }
      }
      if (json.rates) {
        for (const [curr, val] of Object.entries(json.rates)) {
          if (typeof val === "number" && Number.isFinite(val) && val > 0) {
            rates.set(curr.toUpperCase(), val);
          }
        }
      }
    }
  } catch {
    // Continue to Frankfurter / fallbacks
  }

  // 2. Overlay ECB reference rates from Frankfurter
  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD", {
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        date?: string;
        rates?: Record<string, number>;
      };
      if (json.date) asOfDate = json.date;
      if (json.rates) {
        for (const [curr, val] of Object.entries(json.rates)) {
          if (typeof val === "number" && Number.isFinite(val) && val > 0) {
            rates.set(curr.toUpperCase(), val);
          }
        }
      }
    }
  } catch {
    // Use open.er-api / fallback rates if offline
  }

  if (rates.has("CNY")) {
    rates.set("RMB", rates.get("CNY")!);
  }

  for (const [currency, ratePerUsd] of rates.entries()) {
    await db
      .insert(fxRates)
      .values({ currency, ratePerUsd, asOfDate, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: fxRates.currency,
        set: { ratePerUsd, asOfDate, updatedAt: new Date() },
      });
  }

  return rates;
}

export async function loadFxRatesMap(): Promise<Map<string, number>> {
  const map = new Map<string, number>(Object.entries(FALLBACK_RATES));
  try {
    const rows = await db.select().from(fxRates);
    for (const r of rows) {
      map.set(r.currency.toUpperCase(), r.ratePerUsd);
    }
  } catch {
    // DB unavailable fallback
  }
  return map;
}
