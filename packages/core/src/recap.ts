import { categoryStats, type CategoryStat } from "./categories";
import { channelStats, hourOfDayTotals, totalWatchedSec, videoStats, type ChannelStat, type TimeRange, type VideoStat } from "./stats";
import { addDays, dayKeyToDate, toDayKey, toMonthKey } from "./time";
import type { DiaryEntry, Snapshot } from "./types";

export interface RecapPeriod {
  kind: "year" | "month";
  /** "2026" or "2026-12" */
  key: string;
  from: number;
  to: number;
}

export function periodFor(key: string): RecapPeriod {
  const [y, m] = key.split("-").map(Number);
  if (m) {
    return { kind: "month", key, from: new Date(y!, m - 1, 1).getTime(), to: new Date(y!, m, 1).getTime() };
  }
  return { kind: "year", key, from: new Date(y!, 0, 1).getTime(), to: new Date(y! + 1, 0, 1).getTime() };
}

export function previousPeriod(p: RecapPeriod): RecapPeriod {
  const [y, m] = p.key.split("-").map(Number);
  if (p.kind === "year") return periodFor(String(y! - 1));
  const d = new Date(y!, m! - 2, 1);
  return periodFor(toMonthKey(d.getTime()));
}

/** Years and months with any watching or diary entries, newest first. */
export function recapPeriods(data: Pick<Snapshot, "sessions" | "diary">): { years: string[]; months: string[] } {
  const months = new Set<string>();
  for (const s of data.sessions) months.add(toMonthKey(s.startedAt));
  for (const e of data.diary) months.add(e.watchedOn.slice(0, 7));
  const sorted = [...months].sort().reverse();
  return { years: [...new Set(sorted.map((m) => m.slice(0, 4)))], months: sorted };
}

export interface Recap {
  period: RecapPeriod;
  totalSec: number;
  previousTotalSec: number;
  /** Diary videos (finished or logged) in the period. */
  videoCount: number;
  creatorCount: number;
  newCreatorCount: number;
  activeDays: number;
  daysInPeriod: number;
  topCreators: ChannelStat[];
  topVideos: VideoStat[];
  topCategories: CategoryStat[];
  busiestDay: { day: string; watchedSec: number } | null;
  busiestMonth: { month: string; watchedSec: number } | null;
  busiestHour: number | null;
  longestStreak: number;
  diaryEntries: number;
  rewatches: number;
  liked: number;
  averageRating: number | null;
  highestRated: DiaryEntry[];
}

/** Everything for a year in review or monthly recap. Pass position-based data (withPositionTime). */
export function buildRecap(data: Pick<Snapshot, "channels" | "videos" | "sessions" | "diary">, key: string, now = Date.now()): Recap {
  const period = periodFor(key);
  const range: TimeRange = { from: period.from, to: period.to };
  const sessions = data.sessions.filter((s) => s.startedAt >= period.from && s.startedAt < period.to);
  const diary = data.diary.filter((e) => {
    const t = dayKeyToDate(e.watchedOn).getTime();
    return t >= period.from && t < period.to;
  });
  const scoped = { ...data, sessions, diary };

  const perDay = new Map<string, number>();
  for (const s of sessions) perDay.set(toDayKey(s.startedAt), (perDay.get(toDayKey(s.startedAt)) ?? 0) + s.watchedSec);
  const activeDaySet = new Set([...perDay.keys(), ...diary.map((e) => e.watchedOn)]);
  const busiestDay = [...perDay.entries()].sort((a, b) => b[1] - a[1])[0];

  const perMonth = new Map<string, number>();
  for (const s of sessions) perMonth.set(toMonthKey(s.startedAt), (perMonth.get(toMonthKey(s.startedAt)) ?? 0) + s.watchedSec);
  const busiestMonth = period.kind === "year" ? [...perMonth.entries()].sort((a, b) => b[1] - a[1])[0] : undefined;

  const hours = hourOfDayTotals(sessions);
  const maxHour = Math.max(...hours);

  // Longest run of consecutive active days inside the period.
  let longestStreak = 0;
  let run = 0;
  const lastDay = toDayKey(Math.min(period.to - 1, now));
  for (let day = toDayKey(period.from); day <= lastDay; day = addDays(day, 1)) {
    run = activeDaySet.has(day) ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }

  // Creators whose first ever watch falls inside the period.
  const firstSeen = new Map<string, number>();
  for (const s of data.sessions) firstSeen.set(s.channelId, Math.min(firstSeen.get(s.channelId) ?? Infinity, s.startedAt));
  const creators = channelStats(scoped, range);
  const newCreatorCount = creators.filter((c) => (firstSeen.get(c.channelId) ?? Infinity) >= period.from).length;

  const rated = diary.filter((e) => e.rating);
  const end = Math.min(period.to, Math.max(now, period.from + 86_400_000));
  const previous = previousPeriod(period);

  return {
    period,
    totalSec: totalWatchedSec(sessions),
    previousTotalSec: totalWatchedSec(data.sessions, { from: previous.from, to: previous.to }),
    videoCount: new Set(diary.map((e) => e.videoId)).size,
    creatorCount: creators.length,
    newCreatorCount,
    activeDays: activeDaySet.size,
    daysInPeriod: Math.max(1, Math.round((end - period.from) / 86_400_000)),
    topCreators: creators.slice(0, 5),
    topVideos: videoStats(sessions).slice(0, 5),
    topCategories: categoryStats(scoped, range).filter((c) => c.watchedSec > 0).slice(0, 5),
    busiestDay: busiestDay ? { day: busiestDay[0], watchedSec: busiestDay[1] } : null,
    busiestMonth: busiestMonth ? { month: busiestMonth[0], watchedSec: busiestMonth[1] } : null,
    busiestHour: maxHour > 0 ? hours.indexOf(maxHour) : null,
    longestStreak,
    diaryEntries: diary.length,
    rewatches: diary.filter((e) => e.rewatch).length,
    liked: diary.filter((e) => e.liked).length,
    averageRating: rated.length ? rated.reduce((sum, e) => sum + e.rating!, 0) / rated.length : null,
    highestRated: [...rated].sort((a, b) => b.rating! - a.rating! || b.watchedOn.localeCompare(a.watchedOn)).slice(0, 3),
  };
}
