/**
 * Android app (Capacitor) integration: links shared from the YouTube app, and
 * importing what the YouTube app played (recorded by the native service).
 * Everything here is a no-op in a normal browser.
 */
import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { candidateToInfo, pickSearchResult, Recorder, searchResults, searchUrl, type Store, type VideoInfo, type WatchSession } from "@iytdb/core";

/** A stretch of playback in the YouTube app, as recorded by the native service. */
export interface AppWatch {
  title: string;
  channel: string;
  durationSec: number;
  startedAt: number;
  endedAt: number;
  watchedSec: number;
  startPositionSec: number;
  endPositionSec: number;
}

interface IytdbPlugin {
  getSharedText(): Promise<{ text: string | null }>;
  hasNotificationAccess(): Promise<{ granted: boolean }>;
  openNotificationAccessSettings(): Promise<void>;
  drainWatches(): Promise<{ watches: AppWatch[] }>;
  addListener(event: "share", fn: (e: { text: string }) => void): Promise<PluginListenerHandle>;
}

export const isNative = () => Capacitor.isNativePlatform();
export const Iytdb = registerPlugin<IytdbPlugin>("Iytdb");

const PENDING_KEY = "iytdb-app-watches";
const CACHE_KEY = "iytdb-app-resolved";

function readJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

/** Finds the video id for a title + channel via YouTube search (cached). */
async function resolve(watch: AppWatch): Promise<VideoInfo | null> {
  const cache = readJson<Record<string, VideoInfo>>(CACHE_KEY, {});
  const key = `${watch.channel}\u0000${watch.title}`;
  if (cache[key]) return cache[key];
  const res = await CapacitorHttp.get({ url: searchUrl(watch.title, watch.channel), headers: { "Accept-Language": "en" } });
  if (res.status !== 200 || typeof res.data !== "string") throw new Error(`YouTube search answered ${res.status}`);
  const match = pickSearchResult(searchResults(res.data), watch.title, watch.channel, watch.durationSec);
  if (!match) return null;
  const info = candidateToInfo({ ...match, durationSec: match.durationSec || watch.durationSec });
  cache[key] = info;
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  return info;
}

export interface ImportResult {
  imported: number;
  unmatched: number;
  waiting: number;
}

/**
 * Takes what the YouTube app played from the native service, finds each video
 * and records it like the extension would (watch time, resume point, diary).
 * Watches that can't be looked up now (e.g. offline) are kept for next time.
 */
export async function importAppWatches(store: Store): Promise<ImportResult> {
  const { watches } = await Iytdb.drainWatches();
  const pending = [...readJson<AppWatch[]>(PENDING_KEY, []), ...watches];
  const keep: AppWatch[] = [];
  let imported = 0;
  let unmatched = 0;
  for (const w of pending) {
    let info: VideoInfo | null;
    try {
      info = await resolve(w);
    } catch {
      keep.push(w);
      continue;
    }
    if (!info) {
      unmatched++;
      continue;
    }
    const session: WatchSession = {
      id: `app-${w.startedAt}`,
      videoId: info.videoId,
      channelId: info.channelId,
      startedAt: w.startedAt,
      endedAt: w.endedAt,
      watchedSec: w.watchedSec,
      startPositionSec: w.startPositionSec,
      endPositionSec: w.endPositionSec,
      device: "YouTube app",
    };
    const recorder = new Recorder(store, () => w.endedAt);
    await recorder.saveMetadata(info);
    await recorder.heartbeat(info, session, w.endPositionSec);
    imported++;
  }
  localStorage.setItem(PENDING_KEY, JSON.stringify(keep));
  return { imported, unmatched, waiting: keep.length };
}

/** Routes links shared to the app (from the YouTube app's Share button) to the log page. */
export async function listenForShares(): Promise<void> {
  const open = (text: string | null) => {
    if (text) window.location.hash = `/log?u=${encodeURIComponent(text)}`;
  };
  open((await Iytdb.getSharedText()).text);
  await Iytdb.addListener("share", (e) => open(e.text));
}
