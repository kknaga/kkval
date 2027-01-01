import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { SUPPORTED_LOCALES } from "./locales";
import { getLocalePromptStrings } from "./localePromptStrings";

const ROOT = process.cwd();

function walkTsxFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsxFiles(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

describe("i18n bundle isolation & integrity", () => {
  it("prevents client components from value-importing multi-locale message dictionaries", () => {
    const files = [
      ...walkTsxFiles(path.join(ROOT, "src/components")),
      ...walkTsxFiles(path.join(ROOT, "src/app")),
    ];
    const offenders: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (!/^\s*["']use client["'];?/m.test(content)) continue;

      const lines = content.split("\n");
      for (const line of lines) {
        if (!/^\s*import\s+/.test(line)) continue;
        if (/^\s*import\s+type\b/.test(line)) continue;
        if (
          /from\s+["']@\/lib\/i18n\/messages["']/.test(line) ||
          /from\s+["']@\/lib\/i18n\/messages\/(?:en|es|ko|pt|ja|zh-tw|de|index)["']/.test(line) ||
          /from\s+["']@\/lib\/risk-feed\/messages["']/.test(line)
        ) {
          offenders.push(`${path.relative(ROOT, file)}: ${line.trim()}`);
        }
      }
    }

    assert.deepEqual(offenders, [], "Client components must not value-import full multi-locale dictionaries");
  });

  it("ensures LanguageSwitcher disables link prefetch and guards Escape for IME", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/components/LanguageSwitcher.tsx"), "utf8");
    const linkMatches = src.match(/<Link\b[\s\S]*?>/g) ?? [];
    assert.ok(linkMatches.length >= 2, "Expected locale Link elements in LanguageSwitcher");
    for (const tag of linkMatches) {
      assert.ok(tag.includes("prefetch={false}"), `Missing prefetch={false} on: ${tag}`);
    }
    assert.ok(src.includes("event.isComposing || event.keyCode === 229"));
    assert.ok(src.includes("base-select"));
    assert.ok(!src.includes("CountryFlagIcon"));
    assert.ok(src.includes("Globe"));
  });

  it("keeps LocaleSwitchPrompt flag-free, defines :lang() + market delta CSS, and preserves health verdicts", () => {
    const prompt = fs.readFileSync(path.join(ROOT, "src/components/LocaleSwitchPrompt.tsx"), "utf8");
    assert.ok(!prompt.includes("CountryFlagIcon"));
    assert.ok(prompt.includes("Globe"));

    const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    for (const token of [
      ":root:lang(ko)",
      "word-break: keep-all",
      ":root:lang(ja)",
      "line-break: strict",
      ":lang(zh-TW)",
      ".market-up",
      ".market-down",
      ".market-tape-up",
      ".market-tape-down",
    ]) {
      assert.ok(css.includes(token), `Missing CSS token: ${token}`);
    }

    const health = fs.readFileSync(path.join(ROOT, "src/components/HealthCheckCard.tsx"), "utf8");
    assert.ok(!health.includes("market-up"));
    assert.ok(!health.includes("market-down"));
  });

  it("provides localized prompt strings for every supported locale", () => {
    for (const loc of SUPPORTED_LOCALES) {
      const s = getLocalePromptStrings(loc.slug, loc.nativeLabel, "English", "browser");
      assert.ok(s.title.length > 0);
      assert.ok(s.body.includes(loc.nativeLabel));
      assert.ok(s.switchBtn.includes(loc.nativeLabel));
      assert.ok(s.stayBtn.includes("English"));
      assert.ok(s.closeLabel.length > 0);
    }
  });
});
