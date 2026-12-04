import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { IndexedDBStore } from "../src/storage/indexeddb";
import { MemoryStore } from "../src/storage/memory";
import { loadSnapshot, replaceSnapshot, type Store } from "../src/storage/store";
import { DEFAULT_SETTINGS, type Snapshot } from "../src/types";

const sample: Snapshot = {
  channels: [{ id: "UC1", name: "Creator", firstSeenAt: 1, updatedAt: 1 }],
  videos: [{ id: "abcdefghijk", title: "Video", channelId: "UC1", durationSec: 600, kind: "video", firstSeenAt: 1, updatedAt: 1 }],
  sessions: [
    {
      id: "s1",
      videoId: "abcdefghijk",
      channelId: "UC1",
      startedAt: 1,
      endedAt: 2,
      watchedSec: 1,
      startPositionSec: 0,
      endPositionSec: 1,
    },
  ],
  progress: [{ videoId: "abcdefghijk", positionSec: 1, durationSec: 600, completed: false, updatedAt: 2 }],
  diary: [{ id: "d1", videoId: "abcdefghijk", watchedOn: "2024-01-01", loggedAt: 2, rewatch: false, auto: true }],
  lists: [{ id: "watch-later", name: "Watch later", builtIn: "watch-later", items: [{ videoId: "abcdefghijk", note: "later", addedAt: 3 }], createdAt: 1, updatedAt: 3 }],
  settings: { ...DEFAULT_SETTINGS, autoResume: true },
};

let dbCounter = 0;
const stores: Record<string, () => Store> = {
  memory: () => new MemoryStore(),
  indexeddb: () => new IndexedDBStore(`test-${++dbCounter}`),
};

for (const [name, make] of Object.entries(stores)) {
  describe(`${name} store`, () => {
    it("round trips a snapshot", async () => {
      const store = make();
      await replaceSnapshot(store, sample);
      expect(await loadSnapshot(store)).toEqual(sample);
    });

    it("gets, updates and deletes single records", async () => {
      const store = make();
      await store.put("progress", sample.progress[0]!);
      expect((await store.get("progress", "abcdefghijk"))?.positionSec).toBe(1);
      await store.put("progress", { ...sample.progress[0]!, positionSec: 50 });
      expect((await store.get("progress", "abcdefghijk"))?.positionSec).toBe(50);
      await store.delete("progress", "abcdefghijk");
      expect(await store.get("progress", "abcdefghijk")).toBeUndefined();
    });

    it("returns default settings when none are stored and clears everything", async () => {
      const store = make();
      expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
      await replaceSnapshot(store, sample);
      await store.clear();
      const snap = await loadSnapshot(store);
      expect(snap.sessions).toEqual([]);
      expect(snap.settings).toEqual(DEFAULT_SETTINGS);
    });

    it("does not leak mutations of returned objects", async () => {
      const store = make();
      await store.put("channels", sample.channels[0]!);
      const got = (await store.get("channels", "UC1"))!;
      got.name = "changed";
      expect((await store.get("channels", "UC1"))!.name).toBe("Creator");
    });
  });
}
