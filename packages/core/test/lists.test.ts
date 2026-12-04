import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addToList, createList, hasVideo, mergeLists, moveItem, newWatchLater, removeFromList, setItemNote, setVideoLists, sortLists, WATCH_LATER_ID } from "../src/lists";
import { IndexedDBStore } from "../src/storage/indexeddb";
import { MemoryStore } from "../src/storage/memory";
import { mergeSnapshots } from "../src/transfer";
import { DEFAULT_SETTINGS } from "../src/types";

describe("lists", () => {
  it("adds, annotates, reorders and removes videos", () => {
    let l = createList(" Horror marathon ", "for October", 1);
    expect(l).toMatchObject({ name: "Horror marathon", description: "for October", items: [] });
    l = addToList(l, "a", "first", 2);
    l = addToList(l, "b", undefined, 3);
    l = addToList(l, "a", "updated note", 4);
    expect(l.items).toEqual([{ videoId: "a", addedAt: 2, note: "updated note" }, { videoId: "b", addedAt: 3 }]);
    l = moveItem(l, "b", -1, 5);
    expect(l.items.map((i) => i.videoId)).toEqual(["b", "a"]);
    expect(moveItem(l, "b", -1)).toBe(l);
    l = setItemNote(l, "a", "", 6);
    expect(l.items[1]).toEqual({ videoId: "a", addedAt: 2 });
    l = removeFromList(l, "b", 7);
    expect(hasVideo(l, "b")).toBe(false);
    expect(() => createList("  ")).toThrow();
  });

  it("always offers Watch later first", () => {
    const sorted = sortLists([createList("Zed"), createList("Alpha")]);
    expect(sorted.map((l) => l.name)).toEqual(["Watch later", "Alpha", "Zed"]);
  });

  it("puts a video in exactly the chosen lists", async () => {
    const store = new MemoryStore();
    const mine = createList("Mine");
    await store.put("lists", mine);
    await setVideoLists(store, "v", [WATCH_LATER_ID, mine.id], "note");
    expect((await store.get("lists", WATCH_LATER_ID))!.items).toEqual([expect.objectContaining({ videoId: "v", note: "note" })]);
    await setVideoLists(store, "v", [WATCH_LATER_ID]);
    expect((await store.get("lists", mine.id))!.items).toEqual([]);
    expect((await store.get("lists", WATCH_LATER_ID))!.items[0]!.note).toBe("note");
  });

  it("merges copies from two devices", () => {
    const a = addToList(newWatchLater(1), "x", "from phone", 2);
    const b = { ...addToList(addToList(newWatchLater(1), "y", undefined, 3), "x", "from laptop", 4), name: "Later" };
    const merged = mergeLists(a, b);
    expect(merged.name).toBe("Later");
    expect(merged.items.map((i) => [i.videoId, i.note])).toEqual([
      ["y", undefined],
      ["x", "from laptop"],
    ]);
    const snap = { channels: [], videos: [], sessions: [], progress: [], diary: [], settings: { ...DEFAULT_SETTINGS } };
    expect(mergeSnapshots({ ...snap, lists: [a] }, { ...snap, lists: [b] }).lists).toHaveLength(1);
  });
});

describe("IndexedDB upgrade", () => {
  it("adds the lists store to a version 1 database without losing data", async () => {
    const name = "upgrade-test";
    await new Promise<void>((resolve) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of ["channels", "videos", "sessions", "diary"]) db.createObjectStore(s, { keyPath: "id" });
        db.createObjectStore("progress", { keyPath: "videoId" });
        db.createObjectStore("meta");
      };
      req.onsuccess = () => {
        const tx = req.result.transaction("channels", "readwrite");
        tx.objectStore("channels").put({ id: "UC1", name: "Kept", firstSeenAt: 1, updatedAt: 1 });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
      };
    });
    const store = new IndexedDBStore(name);
    expect((await store.get("channels", "UC1"))!.name).toBe("Kept");
    await store.put("lists", newWatchLater(1));
    expect(await store.getAll("lists")).toHaveLength(1);
  });
});
