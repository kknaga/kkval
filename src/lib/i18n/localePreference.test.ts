import assert from "node:assert/strict";
import test from "node:test";
import {
  getSmartQuickLocales,
  parseLocalePreferenceStore,
  recordExplicitLocaleSwitchInStore,
  recordLocaleVisitInStore,
} from "./localePreference";

const BASE = Date.UTC(2026, 11, 28, 12, 0, 0);

test("kkval previousLocale ranks first and caps at 2", () => {
  let store = parseLocalePreferenceStore(null);
  store = recordLocaleVisitInStore(store, "en", BASE);
  store = recordExplicitLocaleSwitchInStore(store, "es", "en", BASE + 1000);
  const quick = getSmartQuickLocales(store, "es", {
    browserLanguages: ["es-MX", "ja-JP", "de-DE"],
    now: BASE + 2000,
    maxCount: 2,
  });
  assert.deepEqual(quick, ["en", "ja"]);
});
