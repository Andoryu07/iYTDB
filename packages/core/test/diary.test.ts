import { describe, expect, it } from "vitest";
import {
  createDiaryEntry,
  diaryStats,
  groupDiaryByMonth,
  ratingStars,
  shouldAutoLog,
  updateDiaryEntry,
} from "../src/diary";
import type { DiaryEntry } from "../src/types";

const entry = (id: string, videoId: string, watchedOn: string, extra: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id,
  videoId,
  watchedOn,
  loggedAt: 0,
  rewatch: false,
  auto: true,
  ...extra,
});

describe("createDiaryEntry", () => {
  it("marks rewatches of videos logged on earlier days", () => {
    const diary = [entry("1", "v", "2024-01-01")];
    expect(createDiaryEntry({ videoId: "v", watchedOn: "2024-02-01", loggedAt: 1 }, diary, "2").rewatch).toBe(true);
    expect(createDiaryEntry({ videoId: "w", watchedOn: "2024-02-01", loggedAt: 1 }, diary, "3").rewatch).toBe(false);
  });
  it("keeps optional fields and validates the rating", () => {
    const e = createDiaryEntry({ videoId: "v", watchedOn: "2024-01-01", loggedAt: 1, rating: 4.5, liked: true, note: "great" }, [], "x");
    expect(e).toEqual({
      id: "x",
      videoId: "v",
      watchedOn: "2024-01-01",
      loggedAt: 1,
      rewatch: false,
      auto: false,
      rating: 4.5,
      liked: true,
      note: "great",
    });
    expect(() => createDiaryEntry({ videoId: "v", watchedOn: "2024-01-01", loggedAt: 1, rating: 7 as never }, [])).toThrow();
  });
});

describe("shouldAutoLog", () => {
  it("logs each video at most once per day", () => {
    const diary = [entry("1", "v", "2024-01-01")];
    expect(shouldAutoLog(diary, "v", "2024-01-01")).toBe(false);
    expect(shouldAutoLog(diary, "v", "2024-01-02")).toBe(true);
  });
});

describe("updateDiaryEntry", () => {
  it("applies and clears fields and marks the entry as edited", () => {
    const e = entry("1", "v", "2024-01-01", { rating: 3, note: "ok" });
    const next = updateDiaryEntry(e, { rating: null, note: "", liked: true, watchedOn: "2024-01-02" });
    expect(next).toEqual({ id: "1", videoId: "v", watchedOn: "2024-01-02", loggedAt: 0, rewatch: false, auto: false, liked: true });
  });
  it("rejects bad input", () => {
    expect(() => updateDiaryEntry(entry("1", "v", "2024-01-01"), { watchedOn: "yesterday" })).toThrow();
    expect(() => updateDiaryEntry(entry("1", "v", "2024-01-01"), { rating: 0 as never })).toThrow();
  });
});

describe("groupDiaryByMonth", () => {
  it("groups newest first", () => {
    const groups = groupDiaryByMonth([
      entry("1", "a", "2024-01-05"),
      entry("2", "b", "2024-02-01"),
      entry("3", "c", "2024-01-20"),
    ]);
    expect(groups.map((g) => [g.month, g.entries.map((e) => e.id)])).toEqual([
      ["2024-02", ["2"]],
      ["2024-01", ["3", "1"]],
    ]);
  });
});

describe("ratings and stats", () => {
  it("renders stars", () => {
    expect(ratingStars(3.5)).toBe("★★★½");
    expect(ratingStars(5)).toBe("★★★★★");
    expect(ratingStars(undefined)).toBe("");
  });
  it("summarises the diary", () => {
    const s = diaryStats([
      entry("1", "a", "2023-12-31", { rating: 4 }),
      entry("2", "b", "2024-01-01", { rating: 3, liked: true, rewatch: true }),
      entry("3", "c", "2024-01-02"),
    ]);
    expect(s).toMatchObject({ entries: 3, rewatches: 1, liked: 1, rated: 2, averageRating: 3.5, perYear: { "2023": 1, "2024": 2 } });
    expect(s.ratingHistogram["4"]).toBe(1);
  });
});

describe("tags", () => {
  it("normalises tags on create and update", async () => {
    const { normaliseTags, tagCounts } = await import("../src/diary");
    expect(normaliseTags(["#Lore", " lore ", "Comfort  watch", ""])).toEqual(["lore", "comfort watch"]);
    const e = createDiaryEntry({ videoId: "v", watchedOn: "2024-01-01", loggedAt: 1, tags: ["Lore", "lore"] }, [], "t1");
    expect(e.tags).toEqual(["lore"]);
    expect(updateDiaryEntry(e, { tags: [] }).tags).toBeUndefined();
    expect(updateDiaryEntry(e, { tags: ["Horror"] }).tags).toEqual(["horror"]);
    expect(tagCounts([e, { ...e, id: "t2", tags: ["lore", "horror"] }])).toEqual([
      { tag: "lore", count: 2 },
      { tag: "horror", count: 1 },
    ]);
  });
});
