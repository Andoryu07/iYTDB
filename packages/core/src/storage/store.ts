import { DEFAULT_SETTINGS, type Channel, type DiaryEntry, type Progress, type Settings, type Snapshot, type Video, type VideoList, type WatchSession } from "../types";

export interface Collections {
  channels: Channel;
  videos: Video;
  sessions: WatchSession;
  progress: Progress;
  diary: DiaryEntry;
  lists: VideoList;
}

export type CollectionName = keyof Collections;

export const COLLECTIONS: readonly CollectionName[] = ["channels", "videos", "sessions", "progress", "diary", "lists"];

/** Progress is keyed by video id, everything else by its own id. */
export function keyOf<K extends CollectionName>(collection: K, value: Collections[K]): string {
  return collection === "progress" ? (value as Progress).videoId : (value as { id: string }).id;
}

/** Persistence used by the extension and the app. Implementations: memory, IndexedDB. */
export interface Store {
  get<K extends CollectionName>(collection: K, key: string): Promise<Collections[K] | undefined>;
  getAll<K extends CollectionName>(collection: K): Promise<Collections[K][]>;
  put<K extends CollectionName>(collection: K, value: Collections[K]): Promise<void>;
  putMany<K extends CollectionName>(collection: K, values: readonly Collections[K][]): Promise<void>;
  delete<K extends CollectionName>(collection: K, key: string): Promise<void>;
  getSettings(): Promise<Settings>;
  putSettings(settings: Settings): Promise<void>;
  /** Removes all data, including settings. */
  clear(): Promise<void>;
}

export async function loadSnapshot(store: Store): Promise<Snapshot> {
  const [channels, videos, sessions, progress, diary, lists, settings] = await Promise.all([
    store.getAll("channels"),
    store.getAll("videos"),
    store.getAll("sessions"),
    store.getAll("progress"),
    store.getAll("diary"),
    store.getAll("lists"),
    store.getSettings(),
  ]);
  return { channels, videos, sessions, progress, diary, lists, settings };
}

/** Replaces everything in the store with the given snapshot. */
export async function replaceSnapshot(store: Store, snapshot: Snapshot): Promise<void> {
  await store.clear();
  await Promise.all([
    store.putMany("channels", snapshot.channels),
    store.putMany("videos", snapshot.videos),
    store.putMany("sessions", snapshot.sessions),
    store.putMany("progress", snapshot.progress),
    store.putMany("diary", snapshot.diary),
    store.putMany("lists", snapshot.lists ?? []),
    store.putSettings(snapshot.settings),
  ]);
}

export function withDefaultSettings(partial: Partial<Settings> | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(partial ?? {}) };
}
