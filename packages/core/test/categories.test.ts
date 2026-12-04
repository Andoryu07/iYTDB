import { describe, expect, it } from "vitest";
import { categoriesByCreator, categoryStats, creatorCategories, knownCategories, normaliseCategories } from "../src/categories";
import type { Channel, DiaryEntry, Video, WatchSession } from "../src/types";

const ch = (id: string, categories?: string[]): Channel => ({ id, name: id, firstSeenAt: 0, updatedAt: 0, ...(categories ? { categories } : {}) });
const vid = (id: string, channelId: string, category?: string): Video => ({ id, title: id, channelId, durationSec: 100, kind: "video", firstSeenAt: 0, updatedAt: 0, ...(category ? { category } : {}) });
const sess = (videoId: string, channelId: string, watchedSec: number): WatchSession => ({ id: `${videoId}-s`, videoId, channelId, startedAt: 1, endedAt: 2, watchedSec, startPositionSec: 0, endPositionSec: 1 });
const log = (videoId: string): DiaryEntry => ({ id: `${videoId}-d`, videoId, watchedOn: "2026-12-01", loggedAt: 1, rewatch: false, auto: true });

describe("categories", () => {
  const channels = [ch("A"), ch("B", ["Comedy", "Gaming"]), ch("C")];
  const videos = [vid("a1", "A", "Gaming"), vid("a2", "A", "Gaming"), vid("a3", "A", "Music"), vid("b1", "B", "Entertainment"), vid("c1", "C")];

  it("uses your categories, or the creator's most common YouTube category", () => {
    expect(creatorCategories(channels[0], videos)).toEqual(["Gaming"]);
    expect(creatorCategories(channels[1], videos)).toEqual(["Comedy", "Gaming"]);
    expect(creatorCategories(channels[2], videos)).toEqual([]);
    expect(categoriesByCreator({ channels, videos }).get("A")).toEqual(["Gaming"]);
  });

  it("adds up time and diary videos per category", () => {
    const stats = categoryStats({
      channels,
      videos,
      sessions: [sess("a1", "A", 600), sess("b1", "B", 300), sess("c1", "C", 50)],
      diary: [log("a1"), log("a2"), log("b1")],
    });
    expect(stats).toEqual([
      { category: "Gaming", watchedSec: 900, videoCount: 3, creatorCount: 2 },
      { category: "Comedy", watchedSec: 300, videoCount: 1, creatorCount: 1 },
      { category: "Uncategorized", watchedSec: 50, videoCount: 0, creatorCount: 1 },
    ]);
  });

  it("normalises and lists categories", () => {
    expect(normaliseCategories(["  Lets  play ", "lets play", "", "Vlogs"])).toEqual(["Lets play", "Vlogs"]);
    expect(knownCategories({ channels: [ch("X", ["Speedruns"])], videos: [] })).toContain("Speedruns");
    expect(knownCategories({ channels: [], videos: [] })).toContain("Gaming");
  });
});
