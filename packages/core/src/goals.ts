import { withPositionTime } from "./history";
import { startOfDay } from "./time";
import type { Settings, Snapshot } from "./types";

export interface BudgetProgress {
  usedSec: number;
  limitSec: number;
  /** 0–1 (capped). */
  fraction: number;
  over: boolean;
}

export interface WeeklyGoalProgress {
  done: number;
  goal: number;
  fraction: number;
  reached: boolean;
}

export interface GoalProgress {
  budget?: BudgetProgress;
  weekly?: WeeklyGoalProgress;
}

export function startOfWeek(now: number): number {
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Watch time today (following the playback position, like the statistics). */
export function watchedTodaySec(data: Pick<Snapshot, "sessions" | "progress" | "videos">, now: number): number {
  const from = startOfDay(now);
  const today = data.sessions.filter((s) => s.startedAt >= from);
  return withPositionTime({ ...data, sessions: today }).sessions.reduce((sum, s) => sum + s.watchedSec, 0);
}

/** How you're doing against your daily budget and weekly goal, if set. */
export function goalProgress(data: Pick<Snapshot, "sessions" | "progress" | "videos" | "diary">, settings: Pick<Settings, "dailyLimitMin" | "weeklyGoalVideos">, now: number): GoalProgress {
  const out: GoalProgress = {};
  if (settings.dailyLimitMin && settings.dailyLimitMin > 0) {
    const usedSec = watchedTodaySec(data, now);
    const limitSec = settings.dailyLimitMin * 60;
    out.budget = { usedSec, limitSec, fraction: Math.min(1, usedSec / limitSec), over: usedSec >= limitSec };
  }
  if (settings.weeklyGoalVideos && settings.weeklyGoalVideos > 0) {
    const weekStart = startOfWeek(now);
    const done = new Set(
      data.diary.filter((e) => new Date(`${e.watchedOn}T00:00:00`).getTime() >= weekStart).map((e) => e.videoId),
    ).size;
    const goal = settings.weeklyGoalVideos;
    out.weekly = { done, goal, fraction: Math.min(1, done / goal), reached: done >= goal };
  }
  return out;
}
