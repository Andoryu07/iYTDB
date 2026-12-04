import { describe, expect, it } from "vitest";
import { diaryForVideo, saveDiaryLog } from "../src/logging";
import { MemoryStore } from "../src/storage/memory";

describe("saveDiaryLog", () => {
  it("adds entries, detecting rewatches, and edits them", async () => {
    const store = new MemoryStore();
    const first = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-01-01", liked: true, rating: 4, note: " nice " }, now: 1 });
    expect(first).toMatchObject({ watchedOn: "2024-01-01", liked: true, rating: 4, note: "nice", rewatch: false, auto: false });

    const second = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-02-01", liked: false }, now: 2 });
    expect(second.rewatch).toBe(true);

    const edited = await saveDiaryLog(store, { videoId: "v", entryId: first.id, values: { watchedOn: "2024-01-02", liked: false, rewatch: true } });
    expect(edited).toMatchObject({ id: first.id, watchedOn: "2024-01-02", liked: false, rewatch: true });
    expect(edited.rating).toBeUndefined();
    expect(edited.note).toBeUndefined();

    expect((await diaryForVideo(store, "v")).map((e) => e.watchedOn)).toEqual(["2024-02-01", "2024-01-02"]);
  });

  it("lets the user override rewatch detection", async () => {
    const store = new MemoryStore();
    const e = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-01-01", liked: false, rewatch: true } });
    expect(e.rewatch).toBe(true);
  });
});

describe("creditFullWatch", () => {
  const now = new Date(2024, 4, 10, 20).getTime();
  const setup = async () => {
    const { MemoryStore } = await import("../src/storage/memory");
    const store = new MemoryStore();
    await store.put("videos", { id: "v", title: "V", channelId: "UC1", durationSec: 600, kind: "video", firstSeenAt: 0, updatedAt: 0 });
    // 4 minutes tracked today.
    await store.put("sessions", { id: "t1", videoId: "v", channelId: "UC1", startedAt: now - 3600_000, endedAt: now - 3360_000, watchedSec: 240, startPositionSec: 0, endPositionSec: 240 });
    return store;
  };

  it("tops today's watch time up to the full length and marks the video finished", async () => {
    const store = await setup();
    const entry = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-05-10", liked: false }, now, creditFullLength: true });
    const credit = await store.get("sessions", `log-${entry.id}`);
    expect(credit).toMatchObject({ watchedSec: 360, source: "log", channelId: "UC1", endPositionSec: 600, endedAt: now });
    expect(await store.get("progress", "v")).toMatchObject({ completed: true, positionSec: 600 });
  });

  it("moves the top-up when the date changes and removes it with the entry", async () => {
    const store = await setup();
    const entry = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-05-10", liked: false }, now, creditFullLength: true });
    await saveDiaryLog(store, { videoId: "v", entryId: entry.id, values: { watchedOn: "2024-05-01", liked: false }, now, creditFullLength: true });
    const moved = await store.get("sessions", `log-${entry.id}`);
    expect(moved).toMatchObject({ watchedSec: 600, startedAt: new Date(2024, 4, 1, 12).getTime() });

    const { deleteDiaryLog } = await import("../src/logging");
    await deleteDiaryLog(store, entry.id);
    expect(await store.get("sessions", `log-${entry.id}`)).toBeUndefined();
    expect(await store.get("diary", entry.id)).toBeUndefined();
  });

  it("adds nothing when the whole video was tracked", async () => {
    const store = await setup();
    await store.put("sessions", { id: "t2", videoId: "v", channelId: "UC1", startedAt: now - 1000_000, endedAt: now, watchedSec: 400, startPositionSec: 240, endPositionSec: 600 });
    const entry = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2024-05-10", liked: false }, now, creditFullLength: true });
    expect(await store.get("sessions", `log-${entry.id}`)).toBeUndefined();
  });
});

describe("logging a video that was auto-logged", () => {
  it("updates the automatic entry for that day instead of adding a second one", async () => {
    const { MemoryStore } = await import("../src/storage/memory");
    const store = new MemoryStore();
    await store.put("diary", { id: "auto1", videoId: "v", watchedOn: "2026-12-04", loggedAt: 1, rewatch: false, auto: true });
    const e = await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2026-12-04", liked: true, rating: 4.5 } });
    expect(e).toMatchObject({ id: "auto1", rating: 4.5, liked: true, auto: false });
    expect(await store.getAll("diary")).toHaveLength(1);
    // A different day is a separate (re)watch.
    await saveDiaryLog(store, { videoId: "v", values: { watchedOn: "2026-12-05", liked: false } });
    expect(await store.getAll("diary")).toHaveLength(2);
  });
});
