import { exportSnapshot, IndexedDBStore, loadSnapshot, mergeSnapshots, parseExport, Recorder, replaceSnapshot } from "@iytdb/core";
import { matchesPattern } from "./match-pattern";
import type { ContentMessage, OpenVideoResponse, ResponseMap } from "./messages";

const store = new IndexedDBStore();
const recorder = new Recorder(store);

/** True for pages of the iYTDB app, i.e. where our manifest injects the app bridge. */
function isAppPage(url: string | undefined): boolean {
  if (!url) return false;
  const scripts = chrome.runtime.getManifest().content_scripts ?? [];
  const patterns = scripts.filter((s) => s.js?.includes("app-bridge.js")).flatMap((s) => s.matches ?? []);
  return patterns.some((pattern) => matchesPattern(pattern, url));
}

let syncing: Promise<unknown> = Promise.resolve();

/** Merges the app's history into ours and returns the combined history. */
function syncWithApp(data: unknown) {
  const run = syncing.then(async () => {
    const incoming = parseExport(data);
    const merged = mergeSnapshots(await loadSnapshot(store), incoming);
    await replaceSnapshot(store, merged);
    return exportSnapshot(merged);
  });
  syncing = run.catch(() => undefined);
  return run;
}

async function handle(message: ContentMessage, senderUrl?: string): Promise<ResponseMap[ContentMessage["type"]]> {
  switch (message.type) {
    case "video:open": {
      const decision = await recorder.openVideo(message.info, message.requestedStartSec);
      const settings = await store.getSettings();
      return { decision, settings } satisfies OpenVideoResponse;
    }
    case "video:heartbeat": {
      const settings = await store.getSettings();
      const session =
        message.session && settings.deviceName && !message.session.device
          ? { ...message.session, device: settings.deviceName }
          : message.session;
      return recorder.heartbeat(message.info, session, message.positionSec);
    }
    case "app:sync": {
      if (!isAppPage(senderUrl)) throw new Error("Sync is only allowed from the iYTDB app");
      return syncWithApp(message.data);
    }
  }
}

chrome.runtime.onMessage.addListener((message: ContentMessage, sender, sendResponse) => {
  // Only accept messages from our own content scripts and pages.
  if (sender.id !== chrome.runtime.id) return false;
  handle(message, sender.url)
    .then(sendResponse)
    .catch((err: unknown) => sendResponse({ error: err instanceof Error ? err.message : String(err) }));
  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#/welcome") });
  }
});
