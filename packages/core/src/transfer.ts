import { isRating } from "./diary";
import { withDefaultSettings } from "./storage/store";
import { mergeLists } from "./lists";
import type { Channel, DiaryEntry, ListItem, Progress, Snapshot, Video, VideoList, WatchSession } from "./types";

export const EXPORT_FORMAT = "iytdb";
export const EXPORT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: number;
  data: Snapshot;
}

export class ImportError extends Error {
  override name = "ImportError";
}

export function exportSnapshot(data: Snapshot, now = Date.now()): ExportFile {
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now, data };
}

export function exportFileName(now = Date.now()): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `iytdb-export-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

type Check<T> = (v: unknown) => v is T;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (o: Record<string, unknown>, k: string) => typeof o[k] === "string";
const num = (o: Record<string, unknown>, k: string) => typeof o[k] === "number" && Number.isFinite(o[k]);
const optStr = (o: Record<string, unknown>, k: string) => o[k] === undefined || str(o, k);

const isChannel: Check<Channel> = (v): v is Channel =>
  isObj(v) && str(v, "id") && str(v, "name") && num(v, "firstSeenAt") && num(v, "updatedAt") && optStr(v, "handle");

const isVideo: Check<Video> = (v): v is Video =>
  isObj(v) &&
  str(v, "id") &&
  str(v, "title") &&
  str(v, "channelId") &&
  num(v, "durationSec") &&
  ["video", "short", "live"].includes(v.kind as string) &&
  num(v, "firstSeenAt") &&
  num(v, "updatedAt");

const isSession: Check<WatchSession> = (v): v is WatchSession =>
  isObj(v) &&
  str(v, "id") &&
  str(v, "videoId") &&
  str(v, "channelId") &&
  num(v, "startedAt") &&
  num(v, "endedAt") &&
  num(v, "watchedSec") &&
  num(v, "startPositionSec") &&
  num(v, "endPositionSec");

const isProgress: Check<Progress> = (v): v is Progress =>
  isObj(v) && str(v, "videoId") && num(v, "positionSec") && num(v, "durationSec") && typeof v.completed === "boolean" && num(v, "updatedAt");

const isDiary: Check<DiaryEntry> = (v): v is DiaryEntry =>
  isObj(v) &&
  str(v, "id") &&
  str(v, "videoId") &&
  typeof v.watchedOn === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v.watchedOn) &&
  num(v, "loggedAt") &&
  typeof v.rewatch === "boolean" &&
  (v.rating === undefined || isRating(v.rating)) &&
  optStr(v, "note") &&
  (v.tags === undefined || (Array.isArray(v.tags) && v.tags.every((t) => typeof t === "string")));

const isListItem = (v: unknown): v is ListItem => isObj(v) && str(v, "videoId") && num(v, "addedAt") && optStr(v, "note");

const isList: Check<VideoList> = (v): v is VideoList =>
  isObj(v) &&
  str(v, "id") &&
  str(v, "name") &&
  optStr(v, "description") &&
  Array.isArray(v.items) &&
  v.items.every(isListItem) &&
  num(v, "createdAt") &&
  num(v, "updatedAt");

function list<T>(data: Record<string, unknown>, key: string, check: Check<T>): T[] {
  const value = data[key] ?? [];
  if (!Array.isArray(value)) throw new ImportError(`"${key}" must be a list`);
  return value.map((item, i) => {
    if (!check(item)) throw new ImportError(`Invalid entry ${i} in "${key}"`);
    return item;
  });
}

/** Parses and validates an export file (string or already parsed JSON). */
export function parseExport(input: string | unknown): Snapshot {
  let raw: unknown = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      throw new ImportError("The file is not valid JSON");
    }
  }
  if (!isObj(raw) || raw.format !== EXPORT_FORMAT) throw new ImportError("This is not an iYTDB export file");
  if (typeof raw.version !== "number" || raw.version > EXPORT_VERSION) {
    throw new ImportError("This export was made by a newer version of iYTDB");
  }
  if (!isObj(raw.data)) throw new ImportError("The export file has no data");
  const data = raw.data;
  return {
    channels: list(data, "channels", isChannel),
    videos: list(data, "videos", isVideo),
    sessions: list(data, "sessions", isSession),
    progress: list(data, "progress", isProgress),
    diary: list(data, "diary", isDiary).map((e) => ({ ...e, auto: e.auto ?? false })),
    lists: list(data, "lists", isList),
    settings: withDefaultSettings(isObj(data.settings) ? data.settings : undefined),
  };
}

function mergeBy<T>(a: readonly T[], b: readonly T[], key: (t: T) => string, pick: (x: T, y: T) => T): T[] {
  const map = new Map<string, T>();
  for (const item of a) map.set(key(item), item);
  for (const item of b) {
    const k = key(item);
    const existing = map.get(k);
    map.set(k, existing === undefined ? item : pick(existing, item));
  }
  return [...map.values()];
}

const newer = <T extends { updatedAt: number }>(x: T, y: T) => (y.updatedAt > x.updatedAt ? y : x);

const mergeMeta = <T extends { updatedAt: number; firstSeenAt: number }>(x: T, y: T): T => ({
  ...newer(x, y),
  firstSeenAt: Math.min(x.firstSeenAt, y.firstSeenAt),
});

/**
 * Combines two histories, e.g. from a phone and a laptop. The local snapshot's
 * settings are kept. Duplicate records resolve to the most complete/recent copy.
 */
export function mergeSnapshots(local: Snapshot, incoming: Snapshot): Snapshot {
  const diary = mergeBy(local.diary, incoming.diary, (e) => e.id, (x, y) => {
    if (x.auto !== y.auto) return x.auto ? y : x;
    return y.loggedAt > x.loggedAt ? y : x;
  });
  // Two devices may each have auto-logged the same video on the same day.
  const dedupedDiary = mergeBy(
    diary,
    [],
    (e) => (e.auto ? `auto:${e.videoId}:${e.watchedOn}` : `id:${e.id}`),
    (x) => x,
  );
  const manualDays = new Set(dedupedDiary.filter((e) => !e.auto).map((e) => `${e.videoId}:${e.watchedOn}`));

  return {
    channels: mergeBy(local.channels, incoming.channels, (c) => c.id, mergeMeta),
    videos: mergeBy(local.videos, incoming.videos, (v) => v.id, mergeMeta),
    sessions: mergeBy(local.sessions, incoming.sessions, (s) => s.id, (x, y) => (y.watchedSec > x.watchedSec ? y : x)),
    progress: mergeBy(local.progress, incoming.progress, (p) => p.videoId, newer),
    lists: mergeBy(local.lists ?? [], incoming.lists ?? [], (l) => l.id, mergeLists),
    diary: dedupedDiary.filter((e) => !e.auto || !manualDays.has(`${e.videoId}:${e.watchedOn}`)),
    settings: local.settings,
  };
}
