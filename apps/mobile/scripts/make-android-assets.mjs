// Renders the Android launcher icons and splash screens from branding/*.svg
// (sizes taken from the existing files), using Playwright's Chromium.
//   node apps/mobile/scripts/make-android-assets.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const res = join(here, "..", "android", "app", "src", "main", "res");
const { chromium } = createRequire(import.meta.url)("playwright");
const svg = (name) => `data:image/svg+xml;base64,${readFileSync(join(repo, "branding", name)).toString("base64")}`;

function pngSize(file) {
  const d = readFileSync(file);
  return [d.readUInt32BE(16), d.readUInt32BE(20)];
}

const files = [];
for (const dir of readdirSync(res)) {
  const full = join(res, dir);
  if (!statSync(full).isDirectory()) continue;
  for (const f of readdirSync(full)) if (f.endsWith(".png")) files.push(join(full, f));
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of files) {
  const [w, h] = pngSize(file);
  const name = file.split("/").pop();
  let html;
  if (name === "splash.png") {
    const size = Math.round(Math.min(w, h) * 0.32);
    html = `<body style="margin:0;width:${w}px;height:${h}px;background:#0b0b0d;display:grid;place-items:center"><img src="${svg("icon.svg")}" width="${size}" height="${size}"></body>`;
  } else if (name === "ic_launcher_foreground.png") {
    html = `<body style="margin:0;background:transparent"><img src="${svg("maskable.svg")}" width="${w}" height="${h}" style="display:block"></body>`;
  } else if (name === "ic_launcher_round.png") {
    html = `<body style="margin:0;background:transparent"><img src="${svg("maskable.svg")}" width="${w}" height="${h}" style="display:block;border-radius:50%"></body>`;
  } else {
    html = `<body style="margin:0;background:transparent"><img src="${svg("icon.svg")}" width="${w}" height="${h}" style="display:block"></body>`;
  }
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html>${html}</html>`);
  await page.locator("img").evaluate((img) => img.decode());
  writeFileSync(file, await page.screenshot({ omitBackground: true }));
}
await browser.close();
writeFileSync(
  join(res, "values", "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0B0D</color>\n</resources>\n`,
);
console.log(`Rendered ${files.length} Android images`);
