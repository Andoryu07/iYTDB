/** Helpers for formatting durations and working with local calendar days. */

const pad = (n: number) => String(n).padStart(2, "0");

/** 754 -> "12:34", 3754 -> "1:02:34" (player style timestamp). */
export function formatTimestamp(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Human readable duration: 45 -> "45s", 285 -> "4m 45s", 3720 -> "1h 2m", 90000 -> "1d 1h".
 * Seconds are shown below an hour so short watches aren't rounded away.
 */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s < 60) return `${s}s`;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return sec > 0 ? `${m}m ${sec}s` : `${m}m`;
}

/** Local calendar day for a timestamp, YYYY-MM-DD. */
export function toDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local calendar month for a timestamp, YYYY-MM. */
export function toMonthKey(ts: number): string {
  return toDayKey(ts).slice(0, 7);
}

/** Parse a YYYY-MM-DD key into a local midnight timestamp. */
export function dayKeyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Adds (or subtracts) whole days to a day key. */
export function addDays(key: string, days: number): string {
  const date = dayKeyToDate(key);
  date.setDate(date.getDate() + days);
  return toDayKey(date.getTime());
}

/** Start of the local day containing ts. */
export function startOfDay(ts: number): number {
  return dayKeyToDate(toDayKey(ts)).getTime();
}

/** Parses "1:02:34", "12:34" or "75" into seconds. Returns null when invalid. */
export function parseTimestamp(input: string): number | null {
  const parts = input.trim().split(":");
  if (parts.length === 0 || parts.length > 3) return null;
  let total = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    total = total * 60 + Number(part);
  }
  return total;
}
