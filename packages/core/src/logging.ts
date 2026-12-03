import { createDiaryEntry, updateDiaryEntry } from "./diary";
import type { Store } from "./storage/store";
import type { DiaryEntry, Rating } from "./types";

/** What the user fills in when logging a watch. */
export interface LogValues {
  watchedOn: string;
  rating?: Rating;
  liked: boolean;
  /** Leave undefined to detect rewatches automatically. */
  rewatch?: boolean;
  note?: string;
}

export interface SaveLogInput {
  videoId: string;
  values: LogValues;
  /** Edit this entry instead of adding a new one. */
  entryId?: string;
  now?: number;
}

/** Adds a diary entry for a video, or updates an existing one. */
export async function saveDiaryLog(store: Store, { videoId, values, entryId, now = Date.now() }: SaveLogInput): Promise<DiaryEntry> {
  const note = values.note?.trim() ?? "";
  if (entryId) {
    const existing = await store.get("diary", entryId);
    if (!existing) throw new Error("That diary entry no longer exists");
    const updated = updateDiaryEntry(existing, {
      watchedOn: values.watchedOn,
      rating: values.rating ?? null,
      liked: values.liked,
      note: note || null,
      ...(values.rewatch !== undefined ? { rewatch: values.rewatch } : {}),
    });
    await store.put("diary", updated);
    return updated;
  }
  const diary = await store.getAll("diary");
  const entry = createDiaryEntry(
    { videoId, watchedOn: values.watchedOn, loggedAt: now, liked: values.liked, ...(note ? { note } : {}), ...(values.rating ? { rating: values.rating } : {}) },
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
