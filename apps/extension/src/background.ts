import {
  channelStats,
  diaryForVideo,
  mergeChannelInto,
  createList,
  hasVideo,
  setVideoLists,
  syncWithGist,
  type SyncConfig,
  sortLists,
  toDayKey,
  watchedTodaySec,
  exportSnapshot,
  IndexedDBStore,
  loadSnapshot,
  mergeSnapshots,
  parseExport,
  Recorder,
  replaceSnapshot,
  deleteDiaryLog,
  saveDiaryLog,
  withPositionTime,
} from "@iytdb/core";
import { ChannelDetailsFiller, handleFromAuthorUrl, VideoChannelChecker, type OEmbed } from "./channel-details";
import { matchesPattern } from "./match-pattern";
import { PENDING_IMPORT_KEY, type BudgetReminder, type ChannelContext, type ContentMessage, type ListsForVideo, type OpenVideoResponse, type PendingImport, type ResponseMap, type VideoContext } from "./messages";

const store = new IndexedDBStore();
const recorder = new Recorder(store);
const channelDetails = new ChannelDetailsFiller(store);
const videoChannels = new VideoChannelChecker(store);

/** Fill in missing profile pictures shortly after things change, not on every message. */
let detailsTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleChannelDetails(delayMs = 20_000) {
  if (detailsTimer) clearTimeout(detailsTimer);
  detailsTimer = setTimeout(() => {
    detailsTimer = null;
    // First make sure videos sit under the right creator, then fill in creator details.
    void videoChannels
      .run()
      .catch(() => 0)
      .then(() => channelDetails.schedule());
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

/** All data, with watch time following the playback position (as the dashboard shows it). */
async function statsView() {
  return withPositionTime(await loadSnapshot(store));
}

async function videoContext(videoId: string, pageChannelId?: string): Promise<VideoContext> {
  const data = await statsView();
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

async function channelContext(channelId?: string, handle?: string, name?: string): Promise<ChannelContext> {
  const lower = handle?.toLowerCase();
  // Creators added from a playlist may be stored under their @handle until their
  // channel id is known. The channel page knows it, so merge them right away.
  if (channelId?.startsWith("UC")) {
    const channels = await store.getAll("channels");
    const alias = channels.find((c) => c.id.startsWith("@") && ((lower && c.id.toLowerCase() === lower) || (lower && c.handle?.toLowerCase() === lower)));
    if (alias) {
      const target = channels.find((c) => c.id === channelId);
      await mergeChannelInto(store, alias.id, channelId);
      await store.put("channels", {
        ...alias,
        ...target,
        id: channelId,
        name: target?.name ?? name ?? alias.name,
        handle: target?.handle ?? alias.handle ?? alias.id,
        firstSeenAt: Math.min(alias.firstSeenAt, target?.firstSeenAt ?? alias.firstSeenAt),
        updatedAt: Date.now(),
      });
      await diaryChanged();
    }
  }

  const data = await statsView();
  const byName = name ? data.channels.filter((c) => c.name === name) : [];
  const channel =
    (channelId ? data.channels.find((c) => c.id === channelId) : undefined) ??
    (lower ? data.channels.find((c) => c.handle?.toLowerCase() === lower || c.id.toLowerCase() === lower) : undefined) ??
    (byName.length === 1 ? byName[0] : undefined);
  // Remember the handle so later lookups (and the oEmbed check) can match on it.
  if (channel && handle && !channel.handle && !channel.id.startsWith("@")) {
    await store.put("channels", { ...channel, handle });
  }
  const stat = channel ? channelStats(data).find((s) => s.channelId === channel.id) : undefined;
  return { channelId: channel?.id ?? null, name: channel?.name ?? null, videoCount: stat?.videoCount ?? 0, watchedSec: stat?.watchedSec ?? 0 };
}

/** Tells open YouTube tabs to refresh their "Watched" tags. */
function diaryChanged(): Promise<void> {
  return chrome.storage.local.set({ diaryChangedAt: Date.now() });
}

async function listsForVideo(videoId: string): Promise<ListsForVideo> {
  const lists = sortLists(await store.getAll("lists"));
  const note = lists.flatMap((l) => l.items).find((i) => i.videoId === videoId && i.note)?.note ?? "";
  return {
    lists: lists.map((l) => ({ id: l.id, name: l.name, count: l.items.length, has: hasVideo(l, videoId), builtIn: !!l.builtIn })),
    note,
  };
}

let lastBudgetCheck = 0;
let lastBudgetLimit: number | undefined;

/**
 * Once today's watch time passes the daily budget, returns a reminder: once a
 * day, or again after the user snoozes it. Checked at most once a minute.
 */
async function budgetReminder(): Promise<BudgetReminder | undefined> {
  const settings = await store.getSettings();
  if (!settings.dailyLimitMin) return undefined;
  const now = Date.now();
  // Check at most once a minute, but straight away after the budget was changed.
  if (now - lastBudgetCheck < 60_000 && settings.dailyLimitMin === lastBudgetLimit) return undefined;
  lastBudgetCheck = now;
  lastBudgetLimit = settings.dailyLimitMin;
  const today = toDayKey(now);
  const { budgetRemindedOn, budgetSnoozeUntil = 0 } = (await chrome.storage.local.get(["budgetRemindedOn", "budgetSnoozeUntil"])) as {
    budgetRemindedOn?: string;
    budgetSnoozeUntil?: number;
  };
  if (now < budgetSnoozeUntil) return undefined;
  if (budgetRemindedOn === today && !budgetSnoozeUntil) return undefined;
  const [sessions, progress, videos] = await Promise.all([store.getAll("sessions"), store.getAll("progress"), store.getAll("videos")]);
  const usedSec = watchedTodaySec({ sessions, progress, videos }, now);
  const limitSec = settings.dailyLimitMin * 60;
  if (usedSec < limitSec) return undefined;
  await chrome.storage.local.set({ budgetRemindedOn: today, budgetSnoozeUntil: 0 });
  return { usedSec, limitSec };
}

async function handle(message: ContentMessage, senderUrl?: string): Promise<ResponseMap[ContentMessage["type"]]> {
  switch (message.type) {
    case "video:open": {
      const decision = await recorder.openVideo(message.info, message.requestedStartSec);
      const settings = await store.getSettings();
      scheduleChannelDetails();
      return { decision, settings } satisfies OpenVideoResponse;
    }
    case "video:heartbeat": {
      const settings = await store.getSettings();
      const session =
        message.session && settings.deviceName && !message.session.device
          ? { ...message.session, device: settings.deviceName }
          : message.session;
      const result = await recorder.heartbeat(message.info, session, message.positionSec);
      // A finished video was just logged: let open pages (Log button, tags, ring) catch up.
      if (result?.diaryEntry) await diaryChanged();
      const reminder = result ? await budgetReminder() : undefined;
      return result && reminder ? { ...result, reminder } : result;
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
        // Logging means you watched it: count the whole video, whatever tracking caught.
        creditFullLength: true,
      });
      if (!message.info.channelAvatarUrl) scheduleChannelDetails(5000);
      await diaryChanged();
      return entry;
    }
    case "diary:delete":
      await deleteDiaryLog(store, message.id);
      await diaryChanged();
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
    case "lists:for-video":
      return listsForVideo(message.videoId);
    case "lists:set": {
      await recorder.saveMetadata(message.info);
      const ids = [...message.listIds];
      if (message.newListName?.trim()) {
        const list = createList(message.newListName);
        await store.put("lists", list);
        ids.push(list.id);
      }
      await setVideoLists(store, message.info.videoId, ids, message.note);
      return listsForVideo(message.info.videoId);
    }
    case "video:lookup": {
      // Title and creator from YouTube's public oEmbed endpoint.
      try {
        const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${message.videoId}`)}`;
        const res = await fetch(url, { credentials: "omit" });
        if (!res.ok) return null;
        const embed = (await res.json()) as OEmbed;
        const channelHandle = handleFromAuthorUrl(embed.author_url);
        return {
          ...(embed.title ? { title: embed.title } : {}),
          ...(embed.author_name ? { channelName: embed.author_name } : {}),
          ...(channelHandle ? { channelHandle } : {}),
        };
      } catch {
        return null;
      }
    }
    case "budget:snooze":
      await chrome.storage.local.set({ budgetSnoozeUntil: Date.now() + message.minutes * 60_000 });
      return null;
    case "watched:list": {
      const diary = await store.getAll("diary");
      return { videoIds: [...new Set(diary.map((e) => e.videoId))] };
    }
    case "channel:context":
      return channelContext(message.channelId, message.handle, message.name);
    case "channels:fill":
      scheduleChannelDetails(2000);
      await diaryChanged();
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

/** Encrypted sync runs every 30 minutes when it has been turned on in Settings. */
const SYNC_ALARM = "iytdb-sync";
chrome.alarms.get(SYNC_ALARM).then((alarm) => {
  if (!alarm) void chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 30, delayInMinutes: 1 });
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM) void backgroundSync();
});

async function backgroundSync(): Promise<void> {
  const config = (await chrome.storage.local.get("syncConfig")).syncConfig as SyncConfig | undefined;
  if (!config) return;
  try {
    const result = await syncWithGist(store, config);
    const { lastError: _old, ...rest } = config;
    await chrome.storage.local.set({ syncConfig: { ...rest, gistId: result.gistId, lastSyncedAt: result.at } });
    if (result.merged) await diaryChanged();
  } catch (err) {
    await chrome.storage.local.set({ syncConfig: { ...config, lastError: err instanceof Error ? err.message : String(err) } });
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  // After an update, re-check stored videos (e.g. ones saved under the wrong creator).
  if (details.reason === "update") scheduleChannelDetails(30_000);
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#/welcome") });
  }
});
