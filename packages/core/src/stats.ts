import { addDays, dayKeyToDate, startOfDay, toDayKey } from "./time";
import type { Channel, DiaryEntry, Snapshot, Video, WatchSession } from "./types";

export interface TimeRange {
  /** Inclusive, epoch ms. */
  from?: number;
  /** Exclusive, epoch ms. */
  to?: number;
}

export function inRange(ts: number, range: TimeRange = {}): boolean {
  return (range.from === undefined || ts >= range.from) && (range.to === undefined || ts < range.to);
}

export function filterSessions(sessions: Iterable<WatchSession>, range: TimeRange = {}): WatchSession[] {
  return [...sessions].filter((s) => inRange(s.startedAt, range));
}

export function totalWatchedSec(sessions: Iterable<WatchSession>, range: TimeRange = {}): number {
  let total = 0;
  for (const s of sessions) if (inRange(s.startedAt, range)) total += s.watchedSec;
  return total;
}

export interface ChannelStat {
  channelId: string;
  name: string;
  watchedSec: number;
  /**
   * Distinct videos from this channel you have watched, i.e. that are in your
   * diary (finished, or logged by hand or in bulk). Videos you only started
   * don't count.
   */
  videoCount: number;
  /** Distinct videos from this channel you have at least started (tracked or logged). */
  startedCount: number;
  sessionCount: number;
  lastWatchedAt: number;
}

type ChannelAcc = ChannelStat & { videos: Set<string>; logged: Set<string> };

/** Time and video counts per creator, most watched first. */
export function channelStats(
  data: Pick<Snapshot, "channels" | "sessions"> & { diary?: DiaryEntry[]; videos?: Video[] },
  range: TimeRange = {},
): ChannelStat[] {
  const names = new Map(data.channels.map((c) => [c.id, c.name]));
  const videoChannel = new Map((data.videos ?? []).map((v) => [v.id, v.channelId]));
  const byChannel = new Map<string, ChannelAcc>();

  const acc = (channelId: string): ChannelAcc => {
    let stat = byChannel.get(channelId);
    if (!stat) {
      stat = {
        channelId,
        name: names.get(channelId) ?? channelId,
        watchedSec: 0,
        videoCount: 0,
        startedCount: 0,
        sessionCount: 0,
        lastWatchedAt: 0,
        videos: new Set(),
        logged: new Set(),
      };
      byChannel.set(channelId, stat);
    }
    return stat;
  };

  for (const s of data.sessions) {
    if (!inRange(s.startedAt, range)) continue;
    const stat = acc(s.channelId);
    stat.watchedSec += s.watchedSec;
    stat.sessionCount += 1;
    stat.videos.add(s.videoId);
    stat.lastWatchedAt = Math.max(stat.lastWatchedAt, s.endedAt);
  }

  for (const e of data.diary ?? []) {
    const channelId = videoChannel.get(e.videoId);
    if (!channelId) continue;
    const day = dayKeyToDate(e.watchedOn).getTime();
    // A diary day counts if it overlaps the range.
    const from = range.from === undefined ? undefined : startOfDay(range.from);
    if ((from !== undefined && day < from) || (range.to !== undefined && day >= range.to)) continue;
    const stat = acc(channelId);
    stat.videos.add(e.videoId);
    stat.logged.add(e.videoId);
    stat.lastWatchedAt = Math.max(stat.lastWatchedAt, day);
  }

  return [...byChannel.values()]
    .map(({ videos, logged, ...stat }) => ({ ...stat, videoCount: logged.size, startedCount: videos.size }))
    .sort((a, b) => b.watchedSec - a.watchedSec || b.videoCount - a.videoCount || b.lastWatchedAt - a.lastWatchedAt);
}

export interface VideoStat {
  videoId: string;
  channelId: string;
  watchedSec: number;
  sessionCount: number;
  firstWatchedAt: number;
  lastWatchedAt: number;
}

/** Watch time per video, most watched first. */
export function videoStats(sessions: Iterable<WatchSession>, range: TimeRange = {}): VideoStat[] {
  const map = new Map<string, VideoStat>();
  for (const s of sessions) {
    if (!inRange(s.startedAt, range)) continue;
    const stat = map.get(s.videoId);
    if (stat) {
      stat.watchedSec += s.watchedSec;
      stat.sessionCount += 1;
      stat.firstWatchedAt = Math.min(stat.firstWatchedAt, s.startedAt);
      stat.lastWatchedAt = Math.max(stat.lastWatchedAt, s.endedAt);
    } else {
      map.set(s.videoId, {
        videoId: s.videoId,
        channelId: s.channelId,
        watchedSec: s.watchedSec,
        sessionCount: 1,
        firstWatchedAt: s.startedAt,
        lastWatchedAt: s.endedAt,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.watchedSec - a.watchedSec);
}

export interface DayTotal {
  day: string;
  watchedSec: number;
}

/** Seconds watched per local day between two day keys (inclusive), zero-filled. */
export function dailyTotals(sessions: Iterable<WatchSession>, fromDay: string, toDay: string): DayTotal[] {
  const totals = new Map<string, number>();
  for (const s of sessions) {
    const day = toDayKey(s.startedAt);
    totals.set(day, (totals.get(day) ?? 0) + s.watchedSec);
  }
  const out: DayTotal[] = [];
  for (let day = fromDay; day <= toDay; day = addDays(day, 1)) {
    out.push({ day, watchedSec: totals.get(day) ?? 0 });
  }
  return out;
}

/** Seconds watched per hour of the (local) day, index 0-23. */
export function hourOfDayTotals(sessions: Iterable<WatchSession>): number[] {
  const hours = new Array<number>(24).fill(0);
  for (const s of sessions) hours[new Date(s.startedAt).getHours()]! += s.watchedSec;
  return hours;
}

export interface Streaks {
  /** Consecutive days with watching, ending today (or yesterday). */
  current: number;
  longest: number;
}

/** Day streaks of watching at least `minSec` seconds. */
export function streaks(sessions: Iterable<WatchSession>, now: number, minSec = 60): Streaks {
  const perDay = new Map<string, number>();
  for (const s of sessions) {
    const day = toDayKey(s.startedAt);
    perDay.set(day, (perDay.get(day) ?? 0) + s.watchedSec);
  }
  const days = [...perDay.entries()]
    .filter(([, sec]) => sec >= minSec)
    .map(([d]) => d)
    .sort();

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }

  const active = new Set(days);
  const today = toDayKey(now);
  let cursor = active.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (active.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

export interface Summary {
  todaySec: number;
  weekSec: number;
  monthSec: number;
  allTimeSec: number;
  /** Distinct videos in the diary (the ones that count as watched). */
  videoCount: number;
  /** Distinct videos with any watch time or diary entry. */
  startedCount: number;
  channelCount: number;
  sessionCount: number;
  /** Average seconds per day since the first recorded session. */
  dailyAverageSec: number;
  streaks: Streaks;
}

/** Headline numbers for the dashboard. Weeks start on Monday. */
export function summary(data: Pick<Snapshot, "sessions" | "diary"> & { videos?: Video[] }, now: number): Summary {
  const today = startOfDay(now);
  const weekday = (new Date(today).getDay() + 6) % 7;
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - weekday);
  const monthStart = new Date(new Date(today).getFullYear(), new Date(today).getMonth(), 1).getTime();

  const videos = new Set<string>();
  const channels = new Set<string>();
  let first = Infinity;
  for (const s of data.sessions) {
    videos.add(s.videoId);
    channels.add(s.channelId);
    first = Math.min(first, s.startedAt);
  }
  // Videos logged in the diary without tracked watch time still count as watched.
  const videoChannel = new Map((data.videos ?? []).map((v) => [v.id, v.channelId]));
  for (const e of data.diary) {
    videos.add(e.videoId);
    const channelId = videoChannel.get(e.videoId);
    if (channelId) channels.add(channelId);
  }
  const allTimeSec = totalWatchedSec(data.sessions);
  const days = first === Infinity ? 1 : Math.max(1, Math.round((today - startOfDay(first)) / 86_400_000) + 1);

  return {
    todaySec: totalWatchedSec(data.sessions, { from: today }),
    weekSec: totalWatchedSec(data.sessions, { from: weekStart.getTime() }),
    monthSec: totalWatchedSec(data.sessions, { from: monthStart }),
    allTimeSec,
    videoCount: new Set(data.diary.map((d) => d.videoId)).size,
    startedCount: videos.size,
    channelCount: channels.size,
    sessionCount: data.sessions.length,
    dailyAverageSec: allTimeSec / days,
    streaks: streaks(data.sessions, now),
  };
}

/** Lookup helpers used by the UIs. */
export function indexById<T extends Channel | Video>(items: Iterable<T>): Map<string, T> {
  return new Map([...items].map((i) => [i.id, i]));
}
