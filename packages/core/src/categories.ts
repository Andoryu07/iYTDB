import { channelStats, type TimeRange } from "./stats";
import type { Channel, Snapshot, Video } from "./types";

/** YouTube's own video categories, offered as suggestions. */
export const YOUTUBE_CATEGORIES = [
  "Autos & Vehicles",
  "Comedy",
  "Education",
  "Entertainment",
  "Film & Animation",
  "Gaming",
  "Howto & Style",
  "Music",
  "News & Politics",
  "Nonprofits & Activism",
  "People & Blogs",
  "Pets & Animals",
  "Science & Technology",
  "Sports",
  "Travel & Events",
];

export const UNCATEGORIZED = "Uncategorized";

/** Trims, collapses spaces and drops duplicates (case-insensitively). */
export function normaliseCategories(input: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of input) {
    const c = raw.replace(/\s+/g, " ").trim();
    if (c && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c);
  }
  return out;
}

/**
 * A creator's categories: the ones you set, or else the most common YouTube
 * category among their videos you've seen.
 */
export function creatorCategories(channel: Pick<Channel, "id" | "categories"> | undefined, videos: Iterable<Video>): string[] {
  if (channel?.categories?.length) return channel.categories;
  const counts = new Map<string, number>();
  for (const v of videos) if (v.channelId === channel?.id && v.category) counts.set(v.category, (counts.get(v.category) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return best ? [best[0]] : [];
}

/** Category lookup for every creator. */
export function categoriesByCreator(data: Pick<Snapshot, "channels" | "videos">): Map<string, string[]> {
  const byChannel = new Map<string, Video[]>();
  for (const v of data.videos) {
    const list = byChannel.get(v.channelId);
    if (list) list.push(v);
    else byChannel.set(v.channelId, [v]);
  }
  const out = new Map<string, string[]>();
  for (const c of data.channels) out.set(c.id, creatorCategories(c, byChannel.get(c.id) ?? []));
  return out;
}

export interface CategoryStat {
  category: string;
  watchedSec: number;
  /** Videos in the diary from creators in this category. */
  videoCount: number;
  creatorCount: number;
}

/**
 * Watch time and videos per category (a creator in several categories counts
 * towards each). Creators without a category are grouped as Uncategorized.
 */
export function categoryStats(data: Pick<Snapshot, "channels" | "sessions" | "diary" | "videos">, range: TimeRange = {}): CategoryStat[] {
  const lookup = categoriesByCreator(data);
  const out = new Map<string, CategoryStat>();
  for (const stat of channelStats(data, range)) {
    const cats = lookup.get(stat.channelId);
    for (const category of cats?.length ? cats : [UNCATEGORIZED]) {
      const c = out.get(category) ?? { category, watchedSec: 0, videoCount: 0, creatorCount: 0 };
      c.watchedSec += stat.watchedSec;
      c.videoCount += stat.videoCount;
      c.creatorCount += 1;
      out.set(category, c);
    }
  }
  return [...out.values()].sort((a, b) => b.watchedSec - a.watchedSec || b.videoCount - a.videoCount);
}

/** Every category in use or suggested, for pickers. */
export function knownCategories(data: Pick<Snapshot, "channels" | "videos">): string[] {
  const all = [...YOUTUBE_CATEGORIES];
  for (const c of data.channels) all.push(...(c.categories ?? []));
  for (const v of data.videos) if (v.category) all.push(v.category);
  return normaliseCategories(all).sort((a, b) => a.localeCompare(b));
}
