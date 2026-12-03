import { toDayKey } from "./time";
import type { Progress, WatchSession } from "./types";

/** All watching of one video on one day, shown as a single history entry. */
export interface HistoryEntry {
  key: string;
  day: string;
  videoId: string;
  channelId: string;
  firstStartedAt: number;
  lastEndedAt: number;
  /** Real time spent watching that day. */
  watchedSec: number;
  sessionCount: number;
  /** Where the video is now: the latest playback position (or its end if finished/logged). */
  positionSec: number;
  finished: boolean;
  /** True when the entry includes time added by logging the video. */
  logged: boolean;
}

/**
 * Merges watch sessions into one entry per video per day, newest first.
 * The position follows the latest playback: skipping ahead or back moves it.
 */
export function historyEntries(
  sessions: Iterable<WatchSession>,
  progress: Iterable<Progress> = [],
  durations: Map<string, number> = new Map(),
): HistoryEntry[] {
  const groups = new Map<string, { entry: HistoryEntry; latest: WatchSession; latestTracked?: WatchSession }>();
  for (const s of sessions) {
    const day = toDayKey(s.startedAt);
    const key = `${day}:${s.videoId}`;
    const g = groups.get(key);
    if (!g) {
      groups.set(key, {
        entry: {
          key,
          day,
          videoId: s.videoId,
          channelId: s.channelId,
          firstStartedAt: s.startedAt,
          lastEndedAt: s.endedAt,
          watchedSec: s.watchedSec,
          sessionCount: 1,
          positionSec: 0,
          finished: false,
          logged: s.source === "log",
        },
        latest: s,
        ...(s.source === "log" ? {} : { latestTracked: s }),
      });
      continue;
    }
    const e = g.entry;
    e.firstStartedAt = Math.min(e.firstStartedAt, s.startedAt);
    e.lastEndedAt = Math.max(e.lastEndedAt, s.endedAt);
    e.watchedSec += s.watchedSec;
    e.sessionCount += 1;
    e.logged ||= s.source === "log";
    if (s.endedAt >= g.latest.endedAt) g.latest = s;
    if (s.source !== "log" && (!g.latestTracked || s.endedAt >= g.latestTracked.endedAt)) g.latestTracked = s;
  }

  const progressByVideo = new Map([...progress].map((p) => [p.videoId, p]));
  const newestByVideo = new Map<string, HistoryEntry>();
  for (const { entry } of groups.values()) {
    const prev = newestByVideo.get(entry.videoId);
    if (!prev || entry.lastEndedAt > prev.lastEndedAt) newestByVideo.set(entry.videoId, entry);
  }

  const out: HistoryEntry[] = [];
  for (const { entry, latestTracked } of groups.values()) {
    const duration = durations.get(entry.videoId) ?? 0;
    entry.positionSec = latestTracked?.endPositionSec ?? (entry.logged ? duration : 0);
    const p = progressByVideo.get(entry.videoId);
    // For the most recent day, the saved resume point is where the video is now.
    if (p && newestByVideo.get(entry.videoId) === entry && p.updatedAt >= (latestTracked?.endedAt ?? 0)) {
      entry.positionSec = p.completed ? p.durationSec || duration : p.positionSec;
      entry.finished = p.completed;
    }
    if (entry.logged && !latestTracked) entry.finished = true;
    if (duration > 0 && entry.positionSec >= duration - 1) entry.finished = true;
    entry.positionSec = Math.round(entry.positionSec);
    out.push(entry);
  }
  return out.sort((a, b) => b.lastEndedAt - a.lastEndedAt);
}
