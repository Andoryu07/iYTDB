import { createDiaryEntry } from "./diary";
import { newWatchLater } from "./lists";
import { isCompleted } from "./progress";
import { toDayKey } from "./time";
import { DEFAULT_SETTINGS, type Channel, type DiaryEntry, type Progress, type Rating, type Snapshot, type Video, type WatchSession } from "./types";

/** Small deterministic PRNG so demo data is stable between runs. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CREATORS: [string, string, string, string[]][] = [
  ["Pixel Kitchen", "@pixelkitchen", "Howto & Style", ["One-pan pasta in 15 minutes", "Knife skills for beginners", "Why your bread is dense", "Budget meal prep week"]],
  ["Orbit Lab", "@orbitlab", "Science & Technology", ["How rockets actually land", "The weirdest moons we know", "Building a backyard telescope", "Time dilation, explained"]],
  ["Chalk & Code", "@chalkandcode", "Education", ["Recursion in 12 minutes", "Big O without the maths", "Build a tiny interpreter", "Git branches visualised"]],
  ["Trailhead", "@trailhead", "Travel & Events", ["Solo hike across the ridge", "Ultralight packing list", "Wild camping in the rain"]],
  ["Synth Garden", "@synthgarden", "Music", ["Making a track from one sample", "Analog vs digital synths", "Sound design basics"]],
  ["Retro Shelf", "@retroshelf", "Gaming", ["Restoring a 90s handheld", "The history of cartridges", "Repairing a broken CRT"]],
];

/**
 * Generates a believable few weeks of history, used to preview the dashboard
 * before any real data exists. Ids are prefixed with "demo" so they can be removed.
 */
export function demoSnapshot(now = Date.now(), days = 45, seed = 7): Snapshot {
  const rand = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
  const start = now - days * 86_400_000;

  const channels: Channel[] = [];
  const videos: Video[] = [];
  CREATORS.forEach(([name, handle, category, titles], ci) => {
    const channelId = `demo-UC${String(ci).padStart(2, "0")}`;
    channels.push({ id: channelId, name, handle, firstSeenAt: start, updatedAt: start });
    titles.forEach((title, vi) => {
      videos.push({
        id: `demo${ci}${vi}`.padEnd(11, "x"),
        title,
        channelId,
        durationSec: 240 + Math.floor(rand() * 1800),
        kind: "video",
        category,
        firstSeenAt: start,
        updatedAt: start,
      });
    });
  });

  // Favour some creators so the rankings are interesting.
  const weights = [6, 4, 5, 2, 3, 1];
  const weighted = videos.flatMap((v) => Array(weights[Number(v.channelId.slice(-2))] ?? 1).fill(v) as Video[]);

  const sessions: WatchSession[] = [];
  const position = new Map<string, number>();
  const progressAt = new Map<string, number>();
  const diary: DiaryEntry[] = [];
  let n = 0;

  for (let d = 0; d <= days; d++) {
    const dayStart = new Date(start + d * 86_400_000);
    dayStart.setHours(0, 0, 0, 0);
    const count = rand() < 0.15 ? 0 : 1 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const video = pick(weighted);
      const hour = pick([7, 12, 13, 18, 19, 20, 21, 21, 22, 23]);
      const startedAt = dayStart.getTime() + hour * 3600_000 + Math.floor(rand() * 3000_000);
      if (startedAt > now) continue;
      const from = position.get(video.id) ?? 0;
      const remaining = Math.max(30, video.durationSec - from);
      const watched = Math.min(remaining, Math.floor(remaining * (0.4 + rand() * 0.8)));
      const to = Math.min(video.durationSec, from + watched);
      sessions.push({
        id: `demo-s${++n}`,
        videoId: video.id,
        channelId: video.channelId,
        startedAt,
        endedAt: startedAt + watched * 1000,
        watchedSec: watched,
        startPositionSec: from,
        endPositionSec: to,
      });
      progressAt.set(video.id, startedAt + watched * 1000);
      if (isCompleted(to, video.durationSec)) {
        position.set(video.id, 0);
        const entry = createDiaryEntry(
          { videoId: video.id, watchedOn: toDayKey(startedAt), loggedAt: startedAt + watched * 1000, auto: true },
          diary,
          `demo-d${diary.length + 1}`,
        );
        if (rand() < 0.6) entry.rating = pick<Rating>([2.5, 3, 3.5, 4, 4, 4.5, 5]);
        if (rand() < 0.3) entry.liked = true;
        if (!diary.some((e) => e.videoId === entry.videoId && e.watchedOn === entry.watchedOn)) diary.push(entry);
      } else {
        position.set(video.id, to);
      }
    }
  }

  const progress: Progress[] = videos
    .filter((v) => progressAt.has(v.id))
    .map((v) => {
      const pos = position.get(v.id) ?? 0;
      return {
        videoId: v.id,
        positionSec: pos === 0 ? v.durationSec : pos,
        durationSec: v.durationSec,
        completed: pos === 0,
        updatedAt: progressAt.get(v.id)!,
      };
    });

  // A few videos you haven't watched yet, queued up to watch later.
  const queued: Video[] = [
    ["demo0Q", 0, "Fresh pasta without a machine"],
    ["demo1Q", 1, "What's inside a neutron star"],
    ["demo5Q", 5, "Fixing a Game Boy screen"],
  ].map(([id, ci, title]) => ({
    id: String(id).padEnd(11, "x"),
    title: String(title),
    channelId: `demo-UC${String(ci).padStart(2, "0")}`,
    durationSec: 600 + Number(ci) * 120,
    kind: "video",
    category: CREATORS[Number(ci)]![2],
    firstSeenAt: start,
    updatedAt: start,
  }));
  videos.push(...queued);
  const later = newWatchLater(start);
  later.items = queued.map((v, i) => (i === 0 ? { videoId: v.id, addedAt: start, note: "Recommended by a friend" } : { videoId: v.id, addedAt: start }));
  later.updatedAt = now;

  return { channels, videos, sessions, progress, diary, lists: [later], settings: { ...DEFAULT_SETTINGS } };
}

export function isDemoData(snapshot: Pick<Snapshot, "channels">): boolean {
  return snapshot.channels.some((c) => c.id.startsWith("demo-"));
}
