import { describe, expect, it } from "vitest";
import { buildRecap, periodFor, previousPeriod, recapPeriods } from "../src/recap";
import type { Channel, DiaryEntry, Video, WatchSession } from "../src/types";

const at = (m: number, d: number, h = 20) => new Date(2026, m - 1, d, h).getTime();
const ch = (id: string): Channel => ({ id, name: id, firstSeenAt: 0, updatedAt: 0 });
const vid = (id: string, channelId: string, category: string): Video => ({ id, title: id, channelId, durationSec: 600, kind: "video", category, firstSeenAt: 0, updatedAt: 0 });
const s = (videoId: string, channelId: string, startedAt: number, watchedSec: number): WatchSession => ({
  id: `${videoId}-${startedAt}`, videoId, channelId, startedAt, endedAt: startedAt + watchedSec * 1000, watchedSec, startPositionSec: 0, endPositionSec: watchedSec,
});
const e = (videoId: string, watchedOn: string, extra: Partial<DiaryEntry> = {}): DiaryEntry => ({ id: videoId + watchedOn, videoId, watchedOn, loggedAt: 0, rewatch: false, auto: false, ...extra });

const data = {
  channels: [ch("A"), ch("B")],
  videos: [vid("a1", "A", "Gaming"), vid("a2", "A", "Gaming"), vid("b1", "B", "Music")],
  sessions: [
    s("b1", "B", at(11, 20), 300), // November: B already known
    s("a1", "A", at(12, 1), 600),
    s("a2", "A", at(12, 2), 400),
    s("b1", "B", at(12, 2, 9), 100),
    s("a1", "A", at(12, 4), 200),
  ],
  diary: [e("a1", "2026-12-01", { rating: 4, liked: true }), e("a2", "2026-12-02", { rating: 5 }), e("a1", "2026-12-04", { rewatch: true })],
};

describe("recap", () => {
  it("knows its periods", () => {
    expect(periodFor("2026-12")).toMatchObject({ kind: "month", from: new Date(2026, 11, 1).getTime(), to: new Date(2027, 0, 1).getTime() });
    expect(previousPeriod(periodFor("2026-01")).key).toBe("2025-12");
    expect(previousPeriod(periodFor("2026")).key).toBe("2025");
    expect(recapPeriods(data)).toEqual({ years: ["2026"], months: ["2026-12", "2026-11"] });
  });

  it("summarises a month", () => {
    const r = buildRecap(data, "2026-12", at(12, 4, 22));
    expect(r).toMatchObject({
      totalSec: 1300,
      previousTotalSec: 300,
      videoCount: 2,
      creatorCount: 2,
      newCreatorCount: 1,
      activeDays: 3,
      daysInPeriod: 4,
      busiestHour: 20,
      longestStreak: 2,
      diaryEntries: 3,
      rewatches: 1,
      liked: 1,
      averageRating: 4.5,
      busiestMonth: null,
    });
    expect(r.busiestDay).toEqual({ day: "2026-12-01", watchedSec: 600 });
    expect(r.topCreators[0]!.channelId).toBe("A");
    expect(r.topVideos[0]).toMatchObject({ videoId: "a1", watchedSec: 800 });
    expect(r.topCategories[0]).toMatchObject({ category: "Gaming", watchedSec: 1200 });
    expect(r.highestRated.map((x) => x.videoId)).toEqual(["a2", "a1"]);
  });

  it("finds the busiest month of a year", () => {
    expect(buildRecap(data, "2026", at(12, 4, 22)).busiestMonth).toEqual({ month: "2026-12", watchedSec: 1300 });
  });
});
