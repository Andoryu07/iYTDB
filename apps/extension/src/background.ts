import {
  channelStats,
  diaryForVideo,
  exportSnapshot,
  IndexedDBStore,
  loadSnapshot,
  mergeSnapshots,
  parseExport,
  Recorder,
  replaceSnapshot,
  saveDiaryLog,
} from "@iytdb/core";
import { ChannelDetailsFiller } from "./channel-details";
import { matchesPattern } from "./match-pattern";
import { PENDING_IMPORT_KEY, type ContentMessage, type OpenVideoResponse, type PendingImport, type ResponseMap, type VideoContext } from "./messages";

const store = new IndexedDBStore();
const recorder = new Recorder(store);
const channelDetails = new ChannelDetailsFiller(store);

/** Fill in missing profile pictures shortly after things change, not on every message. */
let detailsTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleChannelDetails(delayMs = 20_000) {
  if (detailsTimer) clearTimeout(detailsTimer);
  detailsTimer = setTimeout(() => {
    detailsTimer = null;
    void channelDetails.schedule();
  }, delayMs);
}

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

async function videoContext(videoId: string, pageChannelId?: string): Promise<VideoContext> {
  const data = await loadSnapshot(store);
  const video = data.videos.find((v) => v.id === videoId);
  const channelId = video?.channelId ?? pageChannelId ?? null;
  const channel = channelId ? data.channels.find((c) => c.id === channelId || c.handle === channelId) : undefined;
  const creator = channel ? (channelStats(data).find((s) => s.channelId === channel.id) ?? null) : null;
  return {
    entries: await diaryForVideo(store, videoId),
    watchedSec: data.sessions.filter((s) => s.videoId === videoId).reduce((sum, s) => sum + s.watchedSec, 0),
    creator,
    channelId: channel?.id ?? channelId,
    title: video?.title ?? null,
  };
}

async function handle(message: ContentMessage, senderUrl?: string): Promise<ResponseMap[ContentMessage["type"]]> {
  switch (message.type) {
    case "video:open": {
      const decision = await recorder.openVideo(message.info, message.requestedStartSec);
      const settings = await store.getSettings();
      if (!message.info.channelAvatarUrl) scheduleChannelDetails();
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
    case "video:metadata": {
      await recorder.saveMetadata(message.info);
      return null;
    }
    case "video:context":
      return videoContext(message.videoId, message.channelId);
    case "diary:save": {
      await recorder.saveMetadata(message.info);
      const entry = await saveDiaryLog(store, {
        videoId: message.info.videoId,
        values: message.values,
        ...(message.entryId ? { entryId: message.entryId } : {}),
      });
      if (!message.info.channelAvatarUrl) scheduleChannelDetails(5000);
      return entry;
    }
    case "diary:delete":
      await store.delete("diary", message.id);
      return null;
    case "dashboard:open":
      await chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html#${message.path}`) });
      return null;
    case "import:stage": {
      const pending: PendingImport = { source: message.source, items: message.items, createdAt: Date.now() };
      await chrome.storage.local.set({ [PENDING_IMPORT_KEY]: pending });
      await chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#/import") });
      return null;
    }
    case "channels:fill":
      scheduleChannelDetails(2000);
      return null;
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

chrome.runtime.onStartup.addListener(() => scheduleChannelDetails(60_000));

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#/welcome") });
  }
});
