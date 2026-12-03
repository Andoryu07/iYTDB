import { describe, expect, it } from "vitest";
import { channelStats, dailyTotals, hourOfDayTotals, streaks, summary, totalWatchedSec, videoStats } from "../src/stats";
import type { Channel, DiaryEntry, Video, WatchSession } from "../src/types";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
let n = 0;
const sess = (videoId: string, channelId: string, startedAt: number, watchedSec: number): WatchSession => ({
  id: `s${++n}`,
  videoId,
  channelId,
  startedAt,
  endedAt: startedAt + watchedSec * 1000,
  watchedSec,
  startPositionSec: 0,
  endPositionSec: watchedSec,
});

const channels: Channel[] = [
  { id: "A", name: "Alpha", firstSeenAt: 0, updatedAt: 0 },
  { id: "B", name: "Beta", firstSeenAt: 0, updatedAt: 0 },
];
const videos: Video[] = [
  { id: "a1", title: "a1", channelId: "A", durationSec: 600, kind: "video", firstSeenAt: 0, updatedAt: 0 },
  { id: "a2", title: "a2", channelId: "A", durationSec: 600, kind: "video", firstSeenAt: 0, updatedAt: 0 },
  { id: "b1", title: "b1", channelId: "B", durationSec: 600, kind: "video", firstSeenAt: 0, updatedAt: 0 },
];
const sessions = [
  sess("a1", "A", at(2024, 5, 1), 300),
  sess("a1", "A", at(2024, 5, 2), 300),
  sess("a2", "A", at(2024, 5, 3), 120),
  sess("b1", "B", at(2024, 5, 3, 20), 1000),
];
const diary: DiaryEntry[] = [
  { id: "d1", videoId: "a1", watchedOn: "2024-05-02", loggedAt: 0, rewatch: false, auto: true },
];

describe("totals", () => {
  it("sums watch time, optionally within a range", () => {
    expect(totalWatchedSec(sessions)).toBe(1720);
    expect(totalWatchedSec(sessions, { from: at(2024, 5, 3, 0) })).toBe(1120);
    expect(totalWatchedSec(sessions, { to: at(2024, 5, 2, 0) })).toBe(300);
  });
});

describe("channelStats", () => {
  it("aggregates time and distinct videos per creator", () => {
    const stats = channelStats({ channels, sessions, diary, videos });
    expect(stats.map((s) => s.channelId)).toEqual(["B", "A"]);
    const alpha = stats.find((s) => s.channelId === "A")!;
    // Only a1 is in the diary; a2 was merely started.
    expect(alpha).toMatchObject({ name: "Alpha", watchedSec: 720, videoCount: 1, startedCount: 2, sessionCount: 3 });
  });
  it("falls back to the id when the channel is unknown", () => {
    const stats = channelStats({ channels: [], sessions: [sess("x", "Z", 0, 10)] });
    expect(stats[0]!.name).toBe("Z");
  });
});

describe("videoStats", () => {
  it("aggregates per video", () => {
    const [top, second] = videoStats(sessions);
    expect(top!.videoId).toBe("b1");
    expect(second).toMatchObject({ videoId: "a1", watchedSec: 600, sessionCount: 2 });
  });
});

describe("dailyTotals and hours", () => {
  it("zero fills the requested days", () => {
    expect(dailyTotals(sessions, "2024-04-30", "2024-05-04")).toEqual([
      { day: "2024-04-30", watchedSec: 0 },
      { day: "2024-05-01", watchedSec: 300 },
      { day: "2024-05-02", watchedSec: 300 },
      { day: "2024-05-03", watchedSec: 1120 },
      { day: "2024-05-04", watchedSec: 0 },
    ]);
  });
  it("buckets by hour of day", () => {
    const hours = hourOfDayTotals(sessions);
    expect(hours[12]).toBe(720);
    expect(hours[20]).toBe(1000);
  });
});

describe("streaks", () => {
  it("counts the current and longest streaks", () => {
    expect(streaks(sessions, at(2024, 5, 3))).toEqual({ current: 3, longest: 3 });
    expect(streaks(sessions, at(2024, 5, 4))).toEqual({ current: 3, longest: 3 });
    expect(streaks(sessions, at(2024, 5, 6))).toEqual({ current: 0, longest: 3 });
  });
  it("ignores days below the minimum", () => {
    expect(streaks([sess("a", "A", at(2024, 1, 1), 10)], at(2024, 1, 1))).toEqual({ current: 0, longest: 0 });
  });
});

describe("summary", () => {
  it("computes headline numbers", () => {
    const s = summary({ sessions, diary }, at(2024, 5, 3, 22));
    expect(s).toMatchObject({
      todaySec: 1120,
      allTimeSec: 1720,
      videoCount: 1,
      startedCount: 3,
      channelCount: 2,
      sessionCount: 4,
    });
    // 2024-05-03 is a Friday; the week started Monday 2024-04-29.
    expect(s.weekSec).toBe(1720);
    expect(s.dailyAverageSec).toBeCloseTo(1720 / 3);
  });
  it("handles an empty history", () => {
    expect(summary({ sessions: [], diary: [] }, Date.now()).allTimeSec).toBe(0);
  });
});

describe("diary-only videos", () => {
  const logged: DiaryEntry[] = [
    ...diary,
    { id: "d2", videoId: "b2", watchedOn: "2024-05-04", loggedAt: 0, rewatch: false, auto: false },
    { id: "d3", videoId: "c1", watchedOn: "2024-04-01", loggedAt: 0, rewatch: false, auto: false },
  ];
  const moreVideos: Video[] = [
    ...videos,
    { id: "b2", title: "b2", channelId: "B", durationSec: 60, kind: "video", firstSeenAt: 0, updatedAt: 0 },
    { id: "c1", title: "c1", channelId: "C", durationSec: 60, kind: "video", firstSeenAt: 0, updatedAt: 0 },
  ];
  const moreChannels: Channel[] = [...channels, { id: "C", name: "Gamma", firstSeenAt: 0, updatedAt: 0 }];

  it("counts logged videos per creator, including creators without watch time", () => {
    const stats = channelStats({ channels: moreChannels, sessions, diary: logged, videos: moreVideos });
    expect(stats.find((s) => s.channelId === "B")).toMatchObject({ videoCount: 1, startedCount: 2, watchedSec: 1000 });
    expect(stats.find((s) => s.channelId === "C")).toMatchObject({ name: "Gamma", videoCount: 1, startedCount: 1, watchedSec: 0, sessionCount: 0 });
  });

  it("applies the range to diary days", () => {
    const stats = channelStats({ channels: moreChannels, sessions, diary: logged, videos: moreVideos }, { from: at(2024, 5, 1, 9) });
    expect(stats.find((s) => s.channelId === "C")).toBeUndefined();
    expect(stats.find((s) => s.channelId === "A")!.videoCount).toBe(1);
  });

  it("includes logged videos in the summary", () => {
    const s = summary({ sessions, diary: logged, videos: moreVideos }, at(2024, 5, 4));
    expect(s.videoCount).toBe(3);
    expect(s.startedCount).toBe(5);
    expect(s.channelCount).toBe(3);
  });
});
