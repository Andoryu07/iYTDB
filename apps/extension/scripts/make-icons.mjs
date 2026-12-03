// Renders the iYTDB icons from branding/icon.svg (and the maskable variant) to
// PNGs for the extension and the app, using Playwright's Chromium.
//   npm run icons -w @iytdb/extension
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const { chromium } = createRequire(import.meta.url)("playwright");

const svg = (name) => `data:image/svg+xml;base64,${readFileSync(join(repo, "branding", name)).toString("base64")}`;
const targets = [
  { dir: join(here, "..", "static", "icons"), source: "icon.svg", sizes: [16, 32, 48, 128] },
  { dir: join(repo, "apps", "app", "public", "icons"), source: "icon.svg", sizes: [16, 32, 48, 180, 192, 512] },
  { dir: join(repo, "apps", "app", "public", "icons"), source: "maskable.svg", sizes: [512], prefix: "maskable" },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { dir, source, sizes, prefix = "icon" } of targets) {
  mkdirSync(dir, { recursive: true });
  for (const size of sizes) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent"><img src="${svg(source)}" width="${size}" height="${size}" style="display:block"></body></html>`);
    await page.locator("img").evaluate((img) => img.decode());
    await page.screenshot({ path: join(dir, `${prefix}-${size}.png`), omitBackground: true });
  }
  console.log(`Icons written to ${dir}`);
}
await browser.close();
copyFileSync(join(repo, "branding", "icon.svg"), join(repo, "apps", "app", "public", "icons", "icon.svg"));
