import { createDiaryEntry, updateDiaryEntry } from "./diary";
import type { Store } from "./storage/store";
import { dayKeyToDate, toDayKey } from "./time";
import type { DiaryEntry, Rating, WatchSession } from "./types";

/** What the user fills in when logging a watch. */
export interface LogValues {
  watchedOn: string;
  rating?: Rating;
  liked: boolean;
  /** Leave undefined to detect rewatches automatically. */
  rewatch?: boolean;
  note?: string;
  tags?: string[];
}

export interface SaveLogInput {
  videoId: string;
  values: LogValues;
  /** Edit this entry instead of adding a new one. */
  entryId?: string;
  now?: number;
  /** Count the whole video as watched on the logged day (see creditFullWatch). */
  creditFullLength?: boolean;
}

/** Adds a diary entry for a video, or updates an existing one. */
export async function saveDiaryLog(store: Store, input: SaveLogInput): Promise<DiaryEntry> {
  const entry = await writeDiaryLog(store, input);
  if (input.creditFullLength) await creditFullWatch(store, entry, input.now);
  return entry;
}

async function writeDiaryLog(store: Store, { videoId, values, entryId, now = Date.now() }: SaveLogInput): Promise<DiaryEntry> {
  const note = values.note?.trim() ?? "";
  if (entryId) {
    const existing = await store.get("diary", entryId);
    if (!existing) throw new Error("That diary entry no longer exists");
    const updated = updateDiaryEntry(existing, {
      watchedOn: values.watchedOn,
      rating: values.rating ?? null,
      liked: values.liked,
      note: note || null,
      ...(values.tags !== undefined ? { tags: values.tags } : {}),
      ...(values.rewatch !== undefined ? { rewatch: values.rewatch } : {}),
    });
    await store.put("diary", updated);
    return updated;
  }
  const diary = await store.getAll("diary");
  // Rating a video that was just logged automatically refines that entry
  // rather than adding a second one for the same day.
  const autoSameDay = diary.find((e) => e.videoId === videoId && e.watchedOn === values.watchedOn && e.auto);
  if (autoSameDay) {
    const updated = updateDiaryEntry(autoSameDay, {
      rating: values.rating ?? null,
      liked: values.liked,
      note: note || null,
      ...(values.tags !== undefined ? { tags: values.tags } : {}),
      ...(values.rewatch !== undefined ? { rewatch: values.rewatch } : {}),
    });
    await store.put("diary", updated);
    return updated;
  }
  const entry = createDiaryEntry(
    {
      videoId,
      watchedOn: values.watchedOn,
      loggedAt: now,
      liked: values.liked,
      ...(note ? { note } : {}),
      ...(values.rating ? { rating: values.rating } : {}),
      ...(values.tags ? { tags: values.tags } : {}),
    },
    diary,
  );
  if (values.rewatch !== undefined) entry.rewatch = values.rewatch;
  await store.put("diary", entry);
  return entry;
}

/** Diary entries for one video, newest first. */
export async function diaryForVideo(store: Store, videoId: string): Promise<DiaryEntry[]> {
  const diary = await store.getAll("diary");
  return diary.filter((e) => e.videoId === videoId).sort((a, b) => b.watchedOn.localeCompare(a.watchedOn) || b.loggedAt - a.loggedAt);
}

export const creditSessionId = (entryId: string) => `log-${entryId}`;

/**
 * Logging a video means you watched it, so top that day's watch time for the
 * video up to its full length with a "log" session (tracking may have missed
 * some or all of it). Re-running replaces the previous top-up, e.g. when the
 * entry's date changes. Also marks the video as finished.
 */
export async function creditFullWatch(store: Store, entry: DiaryEntry, now = Date.now()): Promise<WatchSession | null> {
  const id = creditSessionId(entry.id);
  const video = await store.get("videos", entry.videoId);
  await store.delete("sessions", id);
  if (!video || !(video.durationSec > 0)) return null;

  const dayStart = dayKeyToDate(entry.watchedOn).getTime();
  const nextDay = new Date(dayStart);
  nextDay.setDate(nextDay.getDate() + 1);
  const tracked = (await store.getAll("sessions"))
    .filter((s) => s.videoId === entry.videoId && s.startedAt >= dayStart && s.startedAt < nextDay.getTime())
    .reduce((sum, s) => sum + s.watchedSec, 0);
  const missing = Math.round(video.durationSec - tracked);

  const progress = await store.get("progress", entry.videoId);
  if (!progress || progress.updatedAt <= now) {
    await store.put("progress", { videoId: entry.videoId, positionSec: video.durationSec, durationSec: video.durationSec, completed: true, updatedAt: now });
  }
  if (missing <= 0) return null;

  const isToday = entry.watchedOn === toDayKey(now);
  const startedAt = isToday ? Math.max(dayStart, now - missing * 1000) : dayStart + 12 * 3600_000;
  const session: WatchSession = {
    id,
    videoId: entry.videoId,
    channelId: video.channelId,
    startedAt,
    endedAt: startedAt + missing * 1000,
    watchedSec: missing,
    startPositionSec: 0,
    endPositionSec: video.durationSec,
    source: "log",
  };
  await store.put("sessions", session);
  return session;
}

/** Deletes a diary entry together with the watch time its logging added. */
export async function deleteDiaryLog(store: Store, entryId: string): Promise<void> {
  await Promise.all([store.delete("diary", entryId), store.delete("sessions", creditSessionId(entryId))]);
}
