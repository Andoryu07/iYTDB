import { createId } from "./id";
import type { DiaryEntry, Rating } from "./types";

const RATINGS: readonly number[] = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export function isRating(value: unknown): value is Rating {
  return typeof value === "number" && RATINGS.includes(value);
}

/** Renders a rating as stars, e.g. 3.5 -> "★★★½". */
export function ratingStars(rating: Rating | undefined): string {
  if (!rating) return "";
  return "★".repeat(Math.floor(rating)) + (rating % 1 ? "½" : "");
}

export interface NewDiaryEntry {
  videoId: string;
  watchedOn: string;
  loggedAt: number;
  auto?: boolean;
  rating?: Rating;
  liked?: boolean;
  note?: string;
  tags?: string[];
}

/** Creates an entry, flagging it as a rewatch when the video was logged on an earlier day. */
export function createDiaryEntry(input: NewDiaryEntry, diary: readonly DiaryEntry[], id = createId("d_")): DiaryEntry {
  const rewatch = diary.some((e) => e.videoId === input.videoId && e.watchedOn < input.watchedOn);
  const entry: DiaryEntry = {
    id,
    videoId: input.videoId,
    watchedOn: input.watchedOn,
    loggedAt: input.loggedAt,
    rewatch,
    auto: input.auto ?? false,
  };
  if (input.rating !== undefined) {
    if (!isRating(input.rating)) throw new Error(`Invalid rating: ${input.rating}`);
    entry.rating = input.rating;
  }
  if (input.liked !== undefined) entry.liked = input.liked;
  if (input.note) entry.note = input.note;
  const tags = normaliseTags(input.tags ?? []);
  if (tags.length) entry.tags = tags;
  return entry;
}

/** The tracker logs a finished video at most once per day. */
export function shouldAutoLog(diary: readonly DiaryEntry[], videoId: string, day: string): boolean {
  return !diary.some((e) => e.videoId === videoId && e.watchedOn === day);
}

export type DiaryPatch = Partial<Pick<DiaryEntry, "watchedOn" | "liked" | "rewatch">> & {
  rating?: Rating | null;
  note?: string | null;
  /** Replaces the tags; an empty list or null clears them. */
  tags?: string[] | null;
};

/** Applies user edits to an entry. `null` clears rating/note. */
export function updateDiaryEntry(entry: DiaryEntry, patch: DiaryPatch): DiaryEntry {
  const next: DiaryEntry = { ...entry };
  if (patch.watchedOn !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.watchedOn)) throw new Error(`Invalid date: ${patch.watchedOn}`);
    next.watchedOn = patch.watchedOn;
  }
  if (patch.rating === null) delete next.rating;
  else if (patch.rating !== undefined) {
    if (!isRating(patch.rating)) throw new Error(`Invalid rating: ${patch.rating}`);
    next.rating = patch.rating;
  }
  if (patch.note === null || patch.note === "") delete next.note;
  else if (patch.note !== undefined) next.note = patch.note;
  if (patch.tags !== undefined) {
    const tags = normaliseTags(patch.tags ?? []);
    if (tags.length) next.tags = tags;
    else delete next.tags;
  }
  if (patch.liked !== undefined) next.liked = patch.liked;
  if (patch.rewatch !== undefined) next.rewatch = patch.rewatch;
  next.auto = false;
  return next;
}

/** Newest first: by day, then by when it was logged. */
export function sortDiary(diary: readonly DiaryEntry[]): DiaryEntry[] {
  return [...diary].sort((a, b) => b.watchedOn.localeCompare(a.watchedOn) || b.loggedAt - a.loggedAt);
}

export interface DiaryMonth {
  /** YYYY-MM */
  month: string;
  entries: DiaryEntry[];
}

/** Groups entries by month, newest month first (Letterboxd style diary). */
export function groupDiaryByMonth(diary: readonly DiaryEntry[]): DiaryMonth[] {
  const months: DiaryMonth[] = [];
  for (const entry of sortDiary(diary)) {
    const month = entry.watchedOn.slice(0, 7);
    const last = months[months.length - 1];
    if (last && last.month === month) last.entries.push(entry);
    else months.push({ month, entries: [entry] });
  }
  return months;
}

export interface DiaryStats {
  entries: number;
  rewatches: number;
  liked: number;
  rated: number;
  averageRating: number | null;
  /** Count of entries per rating value, for a ratings histogram. */
  ratingHistogram: Record<string, number>;
  perYear: Record<string, number>;
}

export function diaryStats(diary: readonly DiaryEntry[]): DiaryStats {
  const histogram: Record<string, number> = Object.fromEntries(RATINGS.map((r) => [String(r), 0]));
  const perYear: Record<string, number> = {};
  let rated = 0;
  let ratingSum = 0;
  for (const e of diary) {
    const year = e.watchedOn.slice(0, 4);
    perYear[year] = (perYear[year] ?? 0) + 1;
    if (e.rating) {
      rated += 1;
      ratingSum += e.rating;
      histogram[String(e.rating)] = (histogram[String(e.rating)] ?? 0) + 1;
    }
  }
  return {
    entries: diary.length,
    rewatches: diary.filter((e) => e.rewatch).length,
    liked: diary.filter((e) => e.liked).length,
    rated,
    averageRating: rated ? ratingSum / rated : null,
    ratingHistogram: histogram,
    perYear,
  };
}

/** Lower-cases, trims and de-duplicates tags ("Lore ", "lore" → "lore"). */
export function normaliseTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.replace(/^#/, "").replace(/\s+/g, " ").trim().toLowerCase();
    if (t && t.length <= 40 && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Tags used in the diary with how often, most used first. */
export function tagCounts(diary: readonly DiaryEntry[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of diary) for (const t of e.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
