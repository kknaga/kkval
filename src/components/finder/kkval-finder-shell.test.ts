import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(__dirname, "../../..");

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("KKVal screener uses modest sticky left sidebar with widened container and accordion auto-expand", () => {
  const shell = readRel("src/components/finder/FinderShell.tsx");
  const page = readRel("src/app/[locale]/screen/page.tsx");
  const screener = readRel("src/components/CustomScreener.tsx");
  const css = readRel("src/app/globals.css");

  assert.match(shell, /lg:sticky lg:top-\[76px\]/);
  assert.match(shell, /overscroll-contain/);
  assert.match(shell, /scrollbar-gutter:stable/);
  assert.match(shell, /lg:grid-cols-\[300px_minmax\(0,1fr\)\]/);

  assert.match(page, /max-w-\[1640px\]/);
  assert.match(css, /\.finder-thin-scroll/);

  assert.match(screener, /FinderWorkspace/);
  assert.match(screener, /FinderDesktopSidebar/);
  assert.match(screener, /FinderSidebarHeader/);
  assert.match(screener, /FinderAccordion/);
  assert.match(screener, /FinderRailToggleButton/);
  assert.match(screener, /kk-sheet-dialog/);
});
