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
