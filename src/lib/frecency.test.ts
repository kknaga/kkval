import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FRECENCY_HALF_LIFE_MS,
  FRECENCY_VISIT_COOLDOWN_MS,
  decayFrecencyScore,
  getTopFrecencyEntries,
  parseFrecencyStore,
  recordFrecencyVisitInStore,
} from "./frecency";

describe("frecency history", () => {
  it("applies 7-day exponential half-life decay", () => {
    const t0 = 1_700_000_000_000;
    assert.equal(decayFrecencyScore(4, t0, t0), 4);
    assert.ok(Math.abs(decayFrecencyScore(4, t0, t0 + FRECENCY_HALF_LIFE_MS) - 2) < 1e-6);
    assert.ok(Math.abs(decayFrecencyScore(4, t0, t0 + 2 * FRECENCY_HALF_LIFE_MS) - 1) < 1e-6);
  });

  it("enforces 15m visit cooldown before incrementing score/visits", () => {
    const t0 = 1_700_000_000_000;
    let store = parseFrecencyStore(null);
    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "/stock/NVDA", label: "NVIDIA", sublabel: "NVDA" },
      t0,
    );
    assert.equal(store.entries[0]?.visits, 1);

    // Within cooldown: no increment
    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "/stock/NVDA", label: "NVIDIA", sublabel: "NVDA" },
      t0 + FRECENCY_VISIT_COOLDOWN_MS - 1000,
    );
    assert.equal(store.entries[0]?.visits, 1);

    // After cooldown: increments
    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "/stock/NVDA", label: "NVIDIA", sublabel: "NVDA" },
      t0 + FRECENCY_VISIT_COOLDOWN_MS + 1000,
    );
    assert.equal(store.entries[0]?.visits, 2);
  });

  it("rejects unsafe hrefs and orders by decayed score", () => {
    const t0 = 1_700_000_000_000;
    let store = parseFrecencyStore(null);
    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "https://evil.example", label: "Bad" },
      t0,
    );
    assert.equal(store.entries.length, 0);

    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "/stock/AAPL", label: "Apple", sublabel: "AAPL" },
      t0,
    );
    store = recordFrecencyVisitInStore(
      store,
      { kind: "stock", href: "/stock/RGTI", label: "Rigetti", sublabel: "RGTI" },
      t0 + FRECENCY_HALF_LIFE_MS,
    );
    const top = getTopFrecencyEntries(store, 5, t0 + FRECENCY_HALF_LIFE_MS);
    assert.equal(top[0]?.href, "/stock/RGTI");
    assert.equal(top[1]?.href, "/stock/AAPL");
  });
});
