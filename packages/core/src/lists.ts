import { createId } from "./id";
import type { Store } from "./storage/store";
import type { ListItem, VideoList } from "./types";

export const WATCH_LATER_ID = "watch-later";

export function newWatchLater(now = Date.now()): VideoList {
  return { id: WATCH_LATER_ID, name: "Watch later", builtIn: "watch-later", items: [], createdAt: now, updatedAt: now };
}

export function createList(name: string, description = "", now = Date.now()): VideoList {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Give the list a name");
  const list: VideoList = { id: createId("l_"), name: trimmed, items: [], createdAt: now, updatedAt: now };
  if (description.trim()) list.description = description.trim();
  return list;
}

/** All lists with "Watch later" first (created on first use), then by name. */
export function sortLists(lists: readonly VideoList[]): VideoList[] {
  const all = lists.some((l) => l.id === WATCH_LATER_ID) ? [...lists] : [newWatchLater(0), ...lists];
  return all.sort((a, b) => (a.builtIn ? -1 : b.builtIn ? 1 : a.name.localeCompare(b.name)));
}

export function hasVideo(list: VideoList, videoId: string): boolean {
  return list.items.some((i) => i.videoId === videoId);
}

/** Adds a video (or updates its note when already there); new items go to the end. */
export function addToList(list: VideoList, videoId: string, note: string | undefined, now = Date.now()): VideoList {
  const trimmed = note?.trim();
  const existing = list.items.find((i) => i.videoId === videoId);
  const items = existing
    ? list.items.map((i) => (i.videoId === videoId ? withNote(i, trimmed ?? i.note) : i))
    : [...list.items, withNote({ videoId, addedAt: now }, trimmed)];
  return { ...list, items, updatedAt: now };
}

export function removeFromList(list: VideoList, videoId: string, now = Date.now()): VideoList {
  return { ...list, items: list.items.filter((i) => i.videoId !== videoId), updatedAt: now };
}

export function setItemNote(list: VideoList, videoId: string, note: string, now = Date.now()): VideoList {
  return { ...list, items: list.items.map((i) => (i.videoId === videoId ? withNote(i, note.trim()) : i)), updatedAt: now };
}

/** Moves an item up (-1) or down (+1). */
export function moveItem(list: VideoList, videoId: string, delta: number, now = Date.now()): VideoList {
  const from = list.items.findIndex((i) => i.videoId === videoId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.items.length) return list;
  const items = [...list.items];
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item!);
  return { ...list, items, updatedAt: now };
}

function withNote(item: ListItem, note: string | undefined): ListItem {
  const { note: _old, ...rest } = item;
  return note ? { ...rest, note } : rest;
}

/** Puts a video in exactly the given lists (adding the note where it's added). */
export async function setVideoLists(store: Store, videoId: string, listIds: readonly string[], note?: string, now = Date.now()): Promise<VideoList[]> {
  const lists = sortLists(await store.getAll("lists"));
  const changed: VideoList[] = [];
  for (const list of lists) {
    const want = listIds.includes(list.id);
    const has = hasVideo(list, videoId);
    if (want && (!has || note !== undefined)) changed.push(addToList(list, videoId, note, now));
    else if (!want && has) changed.push(removeFromList(list, videoId, now));
  }
  await store.putMany("lists", changed);
  return changed;
}

/** Merges two copies of the same list: newest name and details, every item from both. */
export function mergeLists(a: VideoList, b: VideoList): VideoList {
  const [older, newer] = a.updatedAt <= b.updatedAt ? [a, b] : [b, a];
  const items = new Map<string, ListItem>();
  for (const item of [...older.items, ...newer.items]) {
    const prev = items.get(item.videoId);
    items.set(item.videoId, prev ? { ...prev, ...item, addedAt: Math.min(prev.addedAt, item.addedAt) } : item);
  }
  const order = [...newer.items.map((i) => i.videoId), ...older.items.map((i) => i.videoId)];
  return { ...newer, items: [...new Set(order)].map((id) => items.get(id)!), createdAt: Math.min(a.createdAt, b.createdAt) };
}
