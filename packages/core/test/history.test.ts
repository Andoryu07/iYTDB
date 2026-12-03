import { describe, expect, it } from "vitest";
import { historyEntries } from "../src/history";
import type { WatchSession } from "../src/types";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const s = (id: string, start: number, watchedSec: number, from: number, to: number, extra: Partial<WatchSession> = {}): WatchSession => ({
  id,
  videoId: "v",
  channelId: "UC1",
  startedAt: start,
  endedAt: start + watchedSec * 1000,
  watchedSec,
  startPositionSec: from,
  endPositionSec: to,
  ...extra,
});

describe("historyEntries", () => {
  it("merges a video's sessions on the same day into one entry at its latest position", () => {
    const [entry, ...rest] = historyEntries([s("a", at(3, 20, 5), 215, 0, 215), s("b", at(3, 20, 12), 285, 425, 710)]);
    expect(rest).toHaveLength(0);
    expect(entry).toMatchObject({ day: "2026-12-03", watchedSec: 500, sessionCount: 2, positionSec: 710, finished: false });
  });

  it("follows the saved position when you skip back", () => {
    const [entry] = historyEntries(
      [s("a", at(3, 20), 600, 0, 860)],
      [{ videoId: "v", positionSec: 830, durationSec: 1500, completed: false, updatedAt: at(3, 21) }],
    );
    expect(entry!.positionSec).toBe(830);
  });

  it("keeps separate days apart and only applies the resume point to the newest", () => {
    const entries = historyEntries(
      [s("a", at(1, 10), 100, 0, 100), s("b", at(3, 10), 100, 100, 200)],
      [{ videoId: "v", positionSec: 250, durationSec: 1000, completed: false, updatedAt: at(3, 11) }],
    );
    expect(entries.map((e) => [e.day, e.positionSec])).toEqual([
      ["2026-12-03", 250],
      ["2026-12-01", 100],
    ]);
  });

  it("marks logged and finished entries", () => {
    const [entry] = historyEntries([s("a", at(3, 10), 120, 0, 120), s("log-1", at(3, 11), 480, 0, 600, { source: "log" })], [], new Map([["v", 600]]));
    expect(entry).toMatchObject({ logged: true, watchedSec: 600, positionSec: 120 });
    const [onlyLogged] = historyEntries([s("log-2", at(4, 12), 600, 0, 600, { source: "log" })], [], new Map([["v", 600]]));
    expect(onlyLogged).toMatchObject({ logged: true, finished: true, positionSec: 600 });
  });
});
