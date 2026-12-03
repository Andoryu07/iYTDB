import { isCompleted } from "./progress";
import { toDayKey } from "./time";
import type { Progress, Snapshot, WatchSession } from "./types";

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
  /**
   * Watch time counted for the day, following the playback position: where the
   * video is now minus where you started that day (the full length once you
   * reach the end or log it). Real time is used when the length is unknown.
   */
  creditedSec: number;
  /** Where playback started that day. */
  startPositionSec: number;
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
  const groups = new Map<string, { entry: HistoryEntry; latest: WatchSession; latestTracked?: WatchSession; earliestTracked?: WatchSession; reachedEnd: boolean }>();
  const reaches = (s: WatchSession) => {
    const d = durations.get(s.videoId) ?? 0;
    return s.source !== "log" && d > 0 && isCompleted(s.endPositionSec, d);
  };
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
          creditedSec: 0,
          startPositionSec: s.source === "log" ? 0 : s.startPositionSec,
          sessionCount: 1,
          positionSec: 0,
          finished: false,
          logged: s.source === "log",
        },
        latest: s,
        reachedEnd: reaches(s),
        ...(s.source === "log" ? {} : { latestTracked: s, earliestTracked: s }),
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
    if (s.source !== "log" && (!g.earliestTracked || s.startedAt < g.earliestTracked.startedAt)) g.earliestTracked = s;
    g.reachedEnd ||= reaches(s);
  }

  const progressByVideo = new Map([...progress].map((p) => [p.videoId, p]));
  const newestByVideo = new Map<string, HistoryEntry>();
  for (const { entry } of groups.values()) {
    const prev = newestByVideo.get(entry.videoId);
    if (!prev || entry.lastEndedAt > prev.lastEndedAt) newestByVideo.set(entry.videoId, entry);
  }

  const out: HistoryEntry[] = [];
  for (const { entry, latestTracked, earliestTracked, reachedEnd } of groups.values()) {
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
    entry.startPositionSec = Math.round(earliestTracked?.startPositionSec ?? 0);

    if (duration > 0) {
      const end = entry.logged || entry.finished || reachedEnd ? duration : entry.positionSec;
      const start = entry.logged ? 0 : entry.startPositionSec;
      entry.creditedSec = Math.max(0, Math.min(duration, end - start));
    } else {
      // Live streams and unknown lengths: no fixed timeline to follow.
      entry.creditedSec = entry.watchedSec;
    }
    out.push(entry);
  }
  return out.sort((a, b) => b.lastEndedAt - a.lastEndedAt);
}

/**
 * The snapshot with its sessions replaced by one per video per day whose
 * watch time follows the playback position (see HistoryEntry.creditedSec).
 * Feed this to the statistics so skipping ahead adds time and rewinding
 * takes it away, while the raw sessions stay untouched for history.
 */
export function withPositionTime<T extends Pick<Snapshot, "sessions" | "progress" | "videos">>(data: T): T {
  const videos = new Map(data.videos.map((v) => [v.id, v]));
  const durations = new Map(data.videos.map((v) => [v.id, v.durationSec]));
  const sessions: WatchSession[] = historyEntries(data.sessions, data.progress, durations).map((e) => ({
    id: `day-${e.key}`,
    videoId: e.videoId,
    channelId: videos.get(e.videoId)?.channelId ?? e.channelId,
    startedAt: e.firstStartedAt,
    endedAt: e.lastEndedAt,
    watchedSec: e.creditedSec,
    startPositionSec: e.startPositionSec,
    endPositionSec: e.positionSec,
  }));
  return { ...data, sessions };
}
