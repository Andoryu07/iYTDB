import { describe, expect, it } from "vitest";
import { goalProgress, startOfWeek } from "../src/goals";
import type { DiaryEntry, Video, WatchSession } from "../src/types";

const now = new Date(2026, 11, 4, 21, 0).getTime(); // Friday
const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
const video: Video = { id: "v", title: "V", channelId: "UC", durationSec: 3600, kind: "video", firstSeenAt: 0, updatedAt: 0 };
const s = (id: string, startedAt: number, from: number, to: number): WatchSession => ({
  id, videoId: "v", channelId: "UC", startedAt, endedAt: startedAt + (to - from) * 1000, watchedSec: to - from, startPositionSec: from, endPositionSec: to,
});
const e = (videoId: string, watchedOn: string): DiaryEntry => ({ id: videoId + watchedOn, videoId, watchedOn, loggedAt: 0, rewatch: false, auto: false });

describe("goals", () => {
  it("weeks start on Monday", () => {
    expect(new Date(startOfWeek(now)).getDate()).toBe(30); // Mon 30 Nov 2026
  });

  it("tracks the daily budget with position-based watch time", () => {
    const data = { sessions: [s("y", at(3, 20), 0, 3000), s("t", at(4, 20), 0, 1500)], progress: [], videos: [video], diary: [] };
    expect(goalProgress(data, { dailyLimitMin: 30 }, now).budget).toEqual({ usedSec: 1500, limitSec: 1800, fraction: 1500 / 1800, over: false });
    expect(goalProgress(data, { dailyLimitMin: 20 }, now).budget!.over).toBe(true);
    expect(goalProgress(data, {}, now).budget).toBeUndefined();
  });

  it("counts distinct videos logged this week", () => {
    const diary = [e("a", "2026-11-29"), e("b", "2026-11-30"), e("c", "2026-12-04"), e("c", "2026-12-04")];
    expect(goalProgress({ sessions: [], progress: [], videos: [], diary }, { weeklyGoalVideos: 3 }, now).weekly).toEqual({ done: 2, goal: 3, fraction: 2 / 3, reached: false });
  });
});
