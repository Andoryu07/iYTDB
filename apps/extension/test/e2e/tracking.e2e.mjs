// End-to-end check: loads the built Chrome extension, opens a mocked YouTube
// watch page, plays it and verifies that the background recorded the watch.
//   npm run build:chrome && node test/e2e/tracking.e2e.mjs
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { fakeChannelPage, fakeHomePage, fakeLockupPlaylistPage, fakePlaylistPage, fakeWatchPage } from "./fake-youtube.mjs";

// Resolved with require so a globally installed Playwright works too.
const { chromium } = createRequire(import.meta.url)("playwright");

const extPath = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "dist", "chrome");
const userDataDir = mkdtempSync(join(tmpdir(), "iytdb-e2e-"));
const VIDEO_ID = "e2eVideo001";

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: true,
  // The full Chromium build (not headless shell) is needed for extensions.
  channel: "chromium",
  args: [`--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`, "--autoplay-policy=no-user-gesture-required"],
});

await context.route("https://www.youtube.com/**", (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === "/") {
    return route.fulfill({ contentType: "text/html", body: fakeHomePage() });
  }
  if (url.pathname === "/oembed") {
    // Only the newer-layout home video is known; everything else looks deleted.
    const known = (url.searchParams.get("url") ?? "").includes("homevideo02");
    return known
      ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ title: "Newer layout video", author_name: "Newer Creator", author_url: "https://www.youtube.com/@newercreator" }) })
      : route.fulfill({ status: 404, body: "Not Found" });
  }
  if (url.pathname.startsWith("/@handleonly")) {
    return route.fulfill({ contentType: "text/html", body: fakeChannelPage({ channelId: "UChandleonlyxxxxxxxxxx", name: "Handle Only", videos: 10, handle: "@HandleOnly" }) });
  }
  if (url.pathname.startsWith("/@fakecreator")) {
    return route.fulfill({ contentType: "text/html", body: fakeChannelPage({}) });
  }
  if (url.pathname === "/playlist") {
    const body = url.searchParams.get("list") === "LL" ? fakePlaylistPage({}) : fakeLockupPlaylistPage({});
    return route.fulfill({ contentType: "text/html", body });
  }
  if (url.pathname === "/watch") {
    const v = url.searchParams.get("v");
    const short = v === "endingvid01";
    return route.fulfill({ contentType: "text/html", body: fakeWatchPage({ videoId: v, ...(short ? { lengthSeconds: 6, finite: true, title: "A short ending" } : {}) }) });
  }
  return route.fulfill({ status: 204, body: "" });
});

let [worker] = context.serviceWorkers();
worker ??= await context.waitForEvent("serviceworker");
const extensionId = new URL(worker.url()).host;

async function readDb() {
  return worker.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("iytdb");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = (name) =>
      new Promise((res) => {
        const req = db.transaction(name).objectStore(name).getAll();
        req.onsuccess = () => res(req.result);
      });
    const out = { channels: await all("channels"), videos: await all("videos"), sessions: await all("sessions"), progress: await all("progress"), diary: await all("diary"), lists: db.objectStoreNames.contains("lists") ? await all("lists") : [] };
    db.close();
    return out;
  });
}

const page = await context.newPage();
page.on("console", (m) => m.type() !== "debug" && console.log("[page]", m.text()));
await page.goto(`https://www.youtube.com/watch?v=${VIDEO_ID}`);
await page.evaluate(() => window.__play());
await page.waitForTimeout(13_000);
await page.evaluate(() => window.__pause());
await page.waitForTimeout(1500);

const data = await readDb();
console.log(JSON.stringify(data, null, 2));
assert.equal(data.videos[0]?.id, VIDEO_ID);
assert.equal(data.videos[0]?.durationSec, 600);
assert.equal(data.videos[0]?.category, "Gaming", "YouTube category saved");
assert.equal(data.channels[0]?.id, "UCfakechannel000000000");
assert.equal(data.channels[0]?.handle, "@fakecreator");
assert.equal(data.channels[0]?.avatarUrl, "https://yt3.ggpht.com/fake-avatar=s176-c-k-c0x00ffffff-no-rj", "profile picture saved");
assert.equal(data.sessions.length, 1);
assert.ok(data.sessions[0].watchedSec >= 8, "watched time recorded");
assert.ok(data.progress[0].positionSec >= 8, "resume position recorded");

// Log the video from the watch page.
const logBar = page.locator("#owner #subscribe-button + [data-iytdb=log-bar]");
await logBar.waitFor();
{
  // Vertically centred with the Subscribe button.
  const sub = await page.locator("#subscribe-button button").boundingBox();
  const log = await logBar.getByRole("button", { name: "＋ Log" }).boundingBox();
  assert.ok(Math.abs(sub.y + sub.height / 2 - (log.y + log.height / 2)) <= 2, "Log button lines up with Subscribe");
}
await logBar.getByRole("button", { name: "＋ Log" }).click();
await logBar.getByRole("button", { name: "4 stars" }).click();
await logBar.getByRole("button", { name: "♡ Like" }).click();
await logBar.locator("textarea").fill("Great one");
await logBar.getByLabel("Tags").fill("Lore, comfort watch");
await logBar.getByRole("button", { name: "Save", exact: true }).click();
await logBar.getByRole("button", { name: /Logged/ }).waitFor();
await logBar.getByText("1 watched from this creator").waitFor();
const afterLog = await readDb();
assert.equal(afterLog.diary.length, 1);
assert.equal(afterLog.diary[0].videoId, VIDEO_ID);
assert.equal(afterLog.diary[0].rating, 4);
assert.equal(afterLog.diary[0].liked, true);
assert.equal(afterLog.diary[0].note, "Great one");
assert.deepEqual(afterLog.diary[0].tags, ["lore", "comfort watch"]);
const loggedTotal = afterLog.sessions.filter((x) => x.videoId === VIDEO_ID).reduce((sum, x) => sum + x.watchedSec, 0);
assert.ok(Math.abs(loggedTotal - 600) <= 2, `logging counts the full length (got ${loggedTotal}s)`);
if (process.env.SCREENSHOT_DIR) {
  await logBar.getByRole("button", { name: /Logged/ }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/log-dialog.png` });
  await logBar.getByRole("button", { name: "Cancel" }).click();
}
console.log("Logged from the watch page");

// The popup shows the video in the active tab and can log it too.
const popup = await context.newPage();
await page.bringToFront();
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
await popup.getByText("Now watching").waitFor();
await popup.getByText("You've watched").waitFor();
await popup.getByText(/Logged today/).waitFor();
await popup.getByRole("button", { name: "Edit log" }).click();
await popup.getByRole("radio", { name: "5 stars", exact: true }).click();
await popup.getByRole("button", { name: "Save" }).click();
await popup.getByText(/Saved · Logged today · ★★★★★/).waitFor();
if (process.env.SCREENSHOT_DIR) await popup.screenshot({ path: `${process.env.SCREENSHOT_DIR}/popup-now.png` });
assert.equal((await readDb()).diary[0].rating, 5);
await popup.close();
console.log("Logged from the popup");

// Logged on an earlier day still shows as logged; "Log again" adds a rewatch.
const earlier = new Date(Date.now() - 10 * 86_400_000);
const earlierDay = `${earlier.getFullYear()}-${String(earlier.getMonth() + 1).padStart(2, "0")}-${String(earlier.getDate()).padStart(2, "0")}`;
await logBar.getByRole("button", { name: /Logged/ }).click();
await logBar.locator("input[type=date]").fill(earlierDay);
await logBar.getByRole("button", { name: "Save", exact: true }).click();
await page.waitForTimeout(500);
await logBar.getByRole("button", { name: /Logged/ }).waitFor();
await logBar.getByRole("button", { name: /Logged/ }).click();
await logBar.getByRole("button", { name: "＋ Log again" }).click();
await logBar.getByRole("button", { name: "Save", exact: true }).click();
await page.waitForTimeout(500);
const rewatches = (await readDb()).diary.filter((e) => e.videoId === VIDEO_ID);
assert.equal(rewatches.length, 2, "log again adds a second entry");
assert.ok(rewatches.some((e) => e.watchedOn === earlierDay));
assert.ok(rewatches.some((e) => e.rewatch), "the new entry is a rewatch");
console.log("Log button stays logged for earlier days and can log again");

// Save the video to Watch later with a note.
await logBar.getByRole("button", { name: "☆ Save" }).click();
assert.ok(await logBar.getByRole("checkbox", { name: /Watch later/ }).isChecked(), "Watch later is suggested");
await logBar.getByLabel("Note").fill("Finish the ending");
await logBar.getByRole("button", { name: "Save", exact: true }).click();
await logBar.getByRole("button", { name: "✓ Saved" }).waitFor();
const queue = (await readDb()).lists?.find((l) => l.id === "watch-later");
assert.deepEqual(queue?.items.map((i) => [i.videoId, i.note]), [[VIDEO_ID, "Finish the ending"]]);
console.log("Saved to Watch later from YouTube");

// The creator's channel page shows how much of their catalogue you've watched.
await page.goto("https://www.youtube.com/@fakecreator");
const ring = page.locator("yt-flexible-actions-view-model > [data-iytdb=channel-ring]");
await ring.getByText("1 of 40 videos watched").waitFor({ timeout: 15_000 });
{
  const sub = await page.getByRole("button", { name: "Subscribe" }).boundingBox();
  const box = await ring.getByRole("button", { name: /videos watched/ }).boundingBox();
  assert.ok(Math.abs(sub.y + sub.height / 2 - (box.y + box.height / 2)) <= 2, "ring sits in the Subscribe row");
}
await ring.getByText("3%").waitFor();
if (process.env.SCREENSHOT_DIR) await page.locator("yt-page-header-view-model").screenshot({ path: `${process.env.SCREENSHOT_DIR}/channel-ring.png` });
console.log("Channel page progress ring shown");

// Videos in the diary get a "✓ Watched" tag on the views/date line.
const watchedTag = page.locator("#tile-watched iytdb-watched");
await watchedTag.waitFor({ state: "attached", timeout: 10_000 });
assert.equal(await page.locator("#tile-unwatched iytdb-watched").count(), 0, "no tag on unwatched videos");
{
  const views = await page.locator("#tile-watched").getByText("▷ 675k").boundingBox();
  const tag = await watchedTag.boundingBox();
  assert.ok(Math.abs(views.y + views.height - (tag.y + tag.height)) <= 3, "tag sits on the views/date line");
  assert.ok(await watchedTag.isVisible(), "tag is visible");
  assert.equal(await watchedTag.evaluate((t) => t.previousElementSibling?.textContent), "4 mo ago", "tag follows the upload date");
}
await ring.getByRole("button", { name: "Show only unwatched" }).click();
await page.locator("#tile-watched").waitFor({ state: "hidden" });
assert.ok(await page.locator("#tile-unwatched").isVisible(), "unwatched videos stay visible");
if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/channel-unwatched.png` });
await ring.getByRole("button", { name: "Show all videos" }).click();
await page.locator("#tile-watched").waitFor({ state: "visible" });
if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/channel-watched-tags.png` });
console.log("Watched tags and the unwatched filter work");

// Switching channels in-page updates the ring once the new channel's data is there.
await page.evaluate(() => window.__switchChannel());
await page.locator("[data-iytdb=channel-ring]").getByText("0 of 12 videos watched").waitFor({ timeout: 15_000 });
assert.equal(await page.getByText("1 of 40 videos watched").count(), 0, "old channel's count is gone");
console.log("Ring follows in-page channel switches");

// A creator only known by @handle (e.g. from a liked videos import) is matched
// and merged with their channel id when you open their channel page.
{
  const seed = await context.newPage();
  await seed.goto(`chrome-extension://${extensionId}/dashboard.html`);
  await seed.evaluate(async () => {
    const db = await new Promise((res) => {
      const r = indexedDB.open("iytdb");
      r.onsuccess = () => res(r.result);
    });
    const tx = db.transaction(["channels", "videos", "diary"], "readwrite");
    tx.objectStore("channels").put({ id: "@HandleOnly", name: "Handle Only", handle: "@HandleOnly", firstSeenAt: 1, updatedAt: 1, detailsCheckedAt: Date.now() });
    tx.objectStore("videos").put({ id: "handlevid01", title: "Liked from a playlist", channelId: "@HandleOnly", durationSec: 300, kind: "video", firstSeenAt: 1, updatedAt: 1, channelCheckedAt: Date.now() });
    tx.objectStore("diary").put({ id: "d-handle", videoId: "handlevid01", watchedOn: "2026-01-01", loggedAt: 1, rewatch: false, auto: false, liked: true });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await seed.close();
}
await page.goto("https://www.youtube.com/@handleonly");
const handleRing = page.locator("[data-iytdb=channel-ring]");
await handleRing.getByText("1 of 10 videos watched").waitFor({ timeout: 15_000 });
const creatorTabPromise = context.waitForEvent("page");
await handleRing.getByRole("button", { name: /videos watched/ }).click();
const creatorTab = await creatorTabPromise;
await creatorTab.locator("h1", { hasText: "Handle Only" }).waitFor({ timeout: 10_000 });
assert.ok(new URL(creatorTab.url()).hash.includes("UChandleonly"), "opens the creator under their channel id");
assert.equal(await creatorTab.getByText("Creator not found").count(), 0);
await creatorTab.close();
const merged = await readDb();
assert.ok(!merged.channels.some((c) => c.id === "@HandleOnly"), "handle record merged");
assert.equal(merged.videos.find((v) => v.id === "handlevid01").channelId, "UChandleonlyxxxxxxxxxx");
console.log("Handle-only creators are matched from their channel page");

// Resume prompt: seed a saved position for another video, then open it.
const RESUME_ID = "e2eVideo002";
await worker.evaluate(async (videoId) => {
  const db = await new Promise((res) => {
    const r = indexedDB.open("iytdb");
    r.onsuccess = () => res(r.result);
  });
  await new Promise((res) => {
    const tx = db.transaction("progress", "readwrite");
    tx.objectStore("progress").put({ videoId, positionSec: 125, durationSec: 600, completed: false, updatedAt: Date.now() });
    tx.oncomplete = res;
  });
  db.close();
}, RESUME_ID);
await page.goto(`https://www.youtube.com/watch?v=${RESUME_ID}`);
await page.waitForSelector("#movie_player [data-iytdb=toast]", { state: "attached", timeout: 10_000 });
console.log("Resume prompt shown");
if (process.env.SCREENSHOT) await page.locator("#movie_player").screenshot({ path: process.env.SCREENSHOT });

// An explicit ?t= start must not trigger the prompt.
await page.goto(`https://www.youtube.com/watch?v=${RESUME_ID}&t=30`);
await page.waitForTimeout(4000);
assert.equal(await page.locator("[data-iytdb=toast]").count(), 0, "no prompt with ?t=");

// Bulk-add the Liked videos playlist through the review page.
await page.goto("https://www.youtube.com/playlist?list=LL");
const addButton = page.locator("[data-iytdb=playlist-button]").getByRole("button");
await addButton.waitFor();
const reviewPagePromise = context.waitForEvent("page");
await addButton.click();
const review = await reviewPagePromise;
await review.getByText("130 videos from").waitFor({ timeout: 60_000 });
console.log("Collected the whole playlist");
const firstRow = review.locator(".bulk-row").first();
await firstRow.getByRole("radio", { name: "3.5 stars", exact: true }).click();
await firstRow.getByLabel("Note").fill("Classic");
await review.getByRole("button", { name: "Select none" }).click();
await firstRow.getByRole("checkbox").first().check();
await review.locator(".bulk-row").nth(1).getByRole("checkbox").first().check();
if (process.env.SCREENSHOT_DIR) await review.screenshot({ path: `${process.env.SCREENSHOT_DIR}/bulk-review.png` });
await review.getByRole("button", { name: "Add 2 videos to diary" }).click();
await review.getByRole("heading", { name: "Diary", exact: true }).waitFor();
const afterBulk = await readDb();
const bulkEntries = afterBulk.diary.filter((e) => e.videoId.startsWith("pl"));
assert.equal(bulkEntries.length, 2);
const classic = bulkEntries.find((e) => e.note === "Classic");
assert.ok(classic, "note saved");
assert.equal(classic.rating, 3.5);
assert.equal(classic.liked, true, "liked videos default to liked");
assert.ok(afterBulk.channels.some((c) => c.id === "UCcreator0xxxxxxxxxxx" && c.handle === "@creator0"));
assert.ok(!afterBulk.videos.some((v) => v.id === "deletedvid1"), "deleted videos skipped");
console.log("Bulk-added liked videos");

// The newer list layout (lockup view models, no loader element) works too.
await page.goto("https://www.youtube.com/playlist?list=PLnewer");
const lockupButton = page.locator("[data-iytdb=playlist-button]").getByRole("button");
await lockupButton.waitFor();
const lockupReviewPromise = context.waitForEvent("page");
await lockupButton.click();
const lockupReview = await lockupReviewPromise;
await lockupReview.getByText("75 videos from").waitFor({ timeout: 60_000 });
await lockupReview.getByText("Lockup video 0", { exact: true }).waitFor();
await lockupReview.getByText("Lockup Creator · 4:00").first().waitFor();
console.log("Collected a playlist in the newer layout");

// Log or save straight from the ⋮ menu of a tile on the home page.
await page.goto("https://www.youtube.com/");
await page.locator("#menu-1 button").click();
const menuLog = page.locator("tp-yt-paper-listbox [data-iytdb=menu-item]").getByRole("button", { name: "Log in iYTDB" });
await menuLog.click();
assert.ok(!(await page.locator("tp-yt-iron-dropdown").isVisible()), "YouTube's menu closes");
const homeDialog = page.locator("[data-iytdb=dialog-host]").last();
await homeDialog.getByRole("button", { name: "4.5 stars" }).click();
await homeDialog.getByRole("button", { name: "Save", exact: true }).click();
await homeDialog.locator(".backdrop").waitFor({ state: "detached" });
{
  const db = await readDb();
  assert.equal(db.diary.find((e) => e.videoId === "homevideo01")?.rating, 4.5, "logged from the menu");
  assert.equal(db.videos.find((v) => v.id === "homevideo01")?.title, "Home tile video");
  assert.equal(db.videos.find((v) => v.id === "homevideo01")?.durationSec, 754);
}
await page.locator("#menu-2").click();
await page.locator("[data-iytdb=menu-item]").getByRole("button", { name: "Save to iYTDB list" }).click();
const saveDialog = page.locator("[data-iytdb=dialog-host]").last();
await saveDialog.getByRole("button", { name: "Save", exact: true }).click();
await saveDialog.locator(".backdrop").waitFor({ state: "detached" });
{
  const db = await readDb();
  assert.ok(db.lists.find((l) => l.id === "watch-later").items.some((i) => i.videoId === "homevideo02"), "saved to Watch later from the menu");
  const v = db.videos.find((x) => x.id === "homevideo02");
  assert.equal(v?.title, "Newer layout video");
  assert.ok(["@newercreator"].includes(v?.channelId) || db.channels.some((c) => c.id === v?.channelId && c.handle === "@newercreator"), "creator found through oEmbed");
}
console.log("Logged and saved from YouTube's ⋮ menu");

// When a video ends: autoplay is stopped and the log dialog opens.
await page.goto("https://www.youtube.com/watch?v=endingvid01");
await page.evaluate(() => window.__play());
const endBar = page.locator("#owner #subscribe-button + [data-iytdb=log-bar]");
await endBar.locator(".backdrop").waitFor({ state: "attached", timeout: 30_000 });
assert.ok(page.url().includes("endingvid01"), "stayed on the video (no autoplay)");
const endState = await page.evaluate(() => ({ paused: document.querySelector("video").paused, ended: document.querySelector("video").ended, autoplayed: !!window.__autoplayed }));
assert.deepEqual(endState, { paused: true, ended: false, autoplayed: false });
await endBar.getByRole("button", { name: "Cancel" }).click();
console.log("Autoplay stopped at the end and the log dialog opened");

// Daily budget: a gentle reminder on YouTube once today's watch time passes it.
// (Leave the paused video first, so the reminder goes to the next one.)
await page.goto("about:blank");
{
  const settingsPage = await context.newPage();
  await settingsPage.goto(`chrome-extension://${extensionId}/dashboard.html#/settings`);
  await settingsPage.getByLabel("Daily time budget").selectOption("15");
  await settingsPage.waitForTimeout(300);
  // Lower it below today's watch time directly (the menu starts at 15 minutes).
  await settingsPage.evaluate(async () => {
    const db = await new Promise((res) => {
      const r = indexedDB.open("iytdb");
      r.onsuccess = () => res(r.result);
    });
    const meta = await new Promise((res) => {
      const req = db.transaction("meta").objectStore("meta").get("settings");
      req.onsuccess = () => res(req.result);
    });
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ ...meta, dailyLimitMin: 1 }, "settings");
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await settingsPage.close();
}
await page.goto(`https://www.youtube.com/watch?v=${VIDEO_ID}`);
await page.evaluate(() => window.__play());
await page.locator("#movie_player [data-iytdb=toast]").waitFor({ state: "attached", timeout: 20_000 });
const remindedOn = await worker.evaluate(() => chrome.storage.local.get("budgetRemindedOn"));
assert.ok(remindedOn.budgetRemindedOn, "reminder recorded for today");
console.log("Daily budget reminder shown");

await context.close();
console.log(`OK (extension ${extensionId})`);
