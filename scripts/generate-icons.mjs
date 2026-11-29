import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire("/Users/kkmac/kkjax/package.json");
const sharp = require("sharp");

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");
const LOGO_SVG = path.join(PUBLIC_DIR, "logo.svg");

const ZINC_BG = { r: 9, g: 9, b: 11, alpha: 1 };

function buildIcoBuffer(pngFrames) {
  const headerSize = 6;
  const entrySize = 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngFrames.length, 4);

  let offset = headerSize + entrySize * pngFrames.length;
  const entries = [];
  const bodies = [];

  for (const { size, buffer } of pngFrames) {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    bodies.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...entries, ...bodies]);
}

async function renderMaskableIcon(svgBuffer, size) {
  const innerSize = Math.round(size * 0.78);
  const logoLayer = await sharp(svgBuffer, { density: 768 })
    .resize(innerSize, innerSize)
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: ZINC_BG,
    },
  })
    .composite([{ input: logoLayer, gravity: "center" }])
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(ICONS_DIR, { recursive: true });
  const svgBuffer = await readFile(LOGO_SVG);

  const [ico16, ico32, ico48, icon192, icon512, mask192, mask512, apple180] =
    await Promise.all([
      sharp(svgBuffer, { density: 512 }).resize(16, 16).png().toBuffer(),
      sharp(svgBuffer, { density: 512 }).resize(32, 32).png().toBuffer(),
      sharp(svgBuffer, { density: 512 }).resize(48, 48).png().toBuffer(),
      sharp(svgBuffer, { density: 768 }).resize(192, 192).png().toBuffer(),
      sharp(svgBuffer, { density: 768 }).resize(512, 512).png().toBuffer(),
      renderMaskableIcon(svgBuffer, 192),
      renderMaskableIcon(svgBuffer, 512),
      renderMaskableIcon(svgBuffer, 180),
    ]);

  const icoBuffer = buildIcoBuffer([
    { size: 16, buffer: ico16 },
    { size: 32, buffer: ico32 },
    { size: 48, buffer: ico48 },
  ]);

  await Promise.all([
    writeFile(path.join(PUBLIC_DIR, "favicon.ico"), icoBuffer),
    writeFile(path.join(PUBLIC_DIR, "apple-touch-icon.png"), apple180),
    writeFile(path.join(ICONS_DIR, "icon-192x192.png"), icon192),
    writeFile(path.join(ICONS_DIR, "icon-512x512.png"), icon512),
    writeFile(path.join(ICONS_DIR, "icon-maskable-192x192.png"), mask192),
    writeFile(path.join(ICONS_DIR, "icon-maskable-512x512.png"), mask512),
  ]);

  console.log("Generated kkval icons.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
