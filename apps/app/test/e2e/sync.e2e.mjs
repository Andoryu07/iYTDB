// End-to-end check of app <-> extension sync.
//   (cd ../extension && node scripts/build.mjs --browser=chrome --dev-app)
//   npm run build && npx vite preview --port 4173 &
//   node test/e2e/sync.e2e.mjs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const extPath = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "extension", "dist", "chrome");
const APP_URL = process.env.APP_URL ?? "http://localhost:4173/";

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "iytdb-sync-")), {
  headless: true,
  channel: "chromium",
  args: [`--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`],
});
let [worker] = context.serviceWorkers();
worker ??= await context.waitForEvent("serviceworker");

// Something the extension recorded. Opening the extension's dashboard creates its database.
const extensionId = new URL(worker.url()).host;
const dashboard = await context.newPage();
await dashboard.goto(`chrome-extension://${extensionId}/dashboard.html`);
await dashboard.getByText("Overview").first().waitFor();
await dashboard.evaluate(async () => {
  const db = await new Promise((res) => {
    const r = indexedDB.open("iytdb");
    r.onsuccess = () => res(r.result);
  });
  const tx = db.transaction(["channels", "videos", "sessions"], "readwrite");
  const now = Date.now();
  tx.objectStore("channels").put({ id: "UCext", name: "Extension Creator", firstSeenAt: now, updatedAt: now });
  tx.objectStore("videos").put({ id: "extVideo001", title: "Recorded by the extension", channelId: "UCext", durationSec: 300, kind: "video", firstSeenAt: now, updatedAt: now });
  tx.objectStore("sessions").put({ id: "s-ext", videoId: "extVideo001", channelId: "UCext", startedAt: now - 60000, endedAt: now, watchedSec: 60, startPositionSec: 0, endPositionSec: 60 });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
});
await dashboard.close();

const page = await context.newPage();
page.on("pageerror", (e) => console.log("[page error]", e.message));
// Turn auto-sync off first so the app can get its own data before the first sync.
await page.goto(APP_URL);
await page.evaluate(() => localStorage.setItem("iytdb-auto-sync", "off"));
await page.goto(`${APP_URL}#/settings`);
await page.reload();
await page.getByText("Connected", { exact: false }).waitFor({ timeout: 10_000 });
console.log("Extension detected by the app");

// Give the app its own data, then sync.
await page.getByText("Try with demo data").click();
await page.getByRole("button", { name: "Sync now" }).click();
await page.getByText("Last synced", { exact: false }).waitFor({ timeout: 10_000 });

await page.goto(`${APP_URL}#/history`);
await page.getByText("Recorded by the extension").first().waitFor({ timeout: 5000 });
console.log("App shows the extension's history");

const check = await context.newPage();
await check.goto(`chrome-extension://${extensionId}/dashboard.html`);
const extVideos = await check.evaluate(async () => {
  const db = await new Promise((res) => {
    const r = indexedDB.open("iytdb");
    r.onsuccess = () => res(r.result);
  });
  const all = await new Promise((res) => {
    const req = db.transaction("videos").objectStore("videos").getAll();
    req.onsuccess = () => res(req.result);
  });
  db.close();
  return all.map((v) => v.id);
});
assert.ok(extVideos.includes("extVideo001"));
assert.ok(extVideos.some((id) => id.startsWith("demo")), "extension received the app's history");
console.log(`Extension now has ${extVideos.length} videos`);

await context.close();
console.log("OK");
