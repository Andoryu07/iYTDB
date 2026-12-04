import { describe, expect, it } from "vitest";
import { exportFileName, exportSnapshot, ImportError, mergeSnapshots, parseExport } from "../src/transfer";
import { DEFAULT_SETTINGS, type Snapshot } from "../src/types";

const empty = (): Snapshot => ({ channels: [], videos: [], sessions: [], progress: [], diary: [], lists: [], settings: { ...DEFAULT_SETTINGS } });

const snap = (): Snapshot => ({
  ...empty(),
  channels: [{ id: "UC1", name: "Old name", firstSeenAt: 5, updatedAt: 5 }],
  videos: [{ id: "abcdefghijk", title: "Video", channelId: "UC1", durationSec: 600, kind: "video", firstSeenAt: 5, updatedAt: 5 }],
  sessions: [
    { id: "s1", videoId: "abcdefghijk", channelId: "UC1", startedAt: 1, endedAt: 2, watchedSec: 10, startPositionSec: 0, endPositionSec: 10 },
  ],
  progress: [{ videoId: "abcdefghijk", positionSec: 10, durationSec: 600, completed: false, updatedAt: 2 }],
  diary: [{ id: "d1", videoId: "abcdefghijk", watchedOn: "2024-01-01", loggedAt: 2, rewatch: false, auto: true }],
});

describe("export / import", () => {
  it("round trips through JSON", () => {
    const file = exportSnapshot(snap(), 123);
    expect(file.format).toBe("iytdb");
    expect(parseExport(JSON.stringify(file))).toEqual(snap());
  });

  it("fills in missing settings and optional lists", () => {
    const parsed = parseExport({ format: "iytdb", version: 1, exportedAt: 0, data: { sessions: [] } });
    expect(parsed).toEqual(empty());
  });

  it("explains what is wrong with bad files", () => {
    expect(() => parseExport("{oops")).toThrow(/not valid JSON/);
    expect(() => parseExport({ hello: 1 })).toThrow(/not an iYTDB export/);
    expect(() => parseExport({ format: "iytdb", version: 99, data: {} })).toThrow(/newer version/);
    const bad = exportSnapshot(snap());
    (bad.data.sessions[0] as unknown as Record<string, unknown>).watchedSec = "lots";
    expect(() => parseExport(bad)).toThrow(ImportError);
    expect(() => parseExport(bad)).toThrow(/entry 0 in "sessions"/);
  });

  it("names files by date", () => {
    expect(exportFileName(new Date(2024, 0, 9).getTime())).toBe("iytdb-export-2024-01-09.json");
  });
});

describe("mergeSnapshots", () => {
  it("unions records and keeps the newest metadata", () => {
    const local = snap();
    const incoming = snap();
    incoming.channels[0] = { id: "UC1", name: "New name", firstSeenAt: 9, updatedAt: 9 };
    incoming.sessions.push({ ...incoming.sessions[0]!, id: "s2", watchedSec: 30 });
    incoming.progress[0] = { ...incoming.progress[0]!, positionSec: 300, updatedAt: 10 };
    const merged = mergeSnapshots(local, incoming);
    expect(merged.channels).toEqual([{ id: "UC1", name: "New name", firstSeenAt: 5, updatedAt: 9 }]);
    expect(merged.sessions.map((s) => s.id).sort()).toEqual(["s1", "s2"]);
    expect(merged.progress[0]!.positionSec).toBe(300);
  });

  it("keeps the longer copy of a session", () => {
    const local = snap();
    const incoming = snap();
    incoming.sessions[0] = { ...incoming.sessions[0]!, watchedSec: 50 };
    expect(mergeSnapshots(local, incoming).sessions[0]!.watchedSec).toBe(50);
    expect(mergeSnapshots(incoming, local).sessions[0]!.watchedSec).toBe(50);
  });

  it("dedupes automatic diary entries and prefers edited ones", () => {
    const local = snap();
    const incoming = snap();
    incoming.diary = [{ id: "d2", videoId: "abcdefghijk", watchedOn: "2024-01-01", loggedAt: 3, rewatch: false, auto: true }];
    expect(mergeSnapshots(local, incoming).diary).toHaveLength(1);

    incoming.diary = [{ ...incoming.diary[0]!, auto: false, rating: 4 }];
    const merged = mergeSnapshots(local, incoming);
    expect(merged.diary).toEqual([incoming.diary[0]]);
  });

  it("keeps local settings", () => {
    const local = snap();
    const incoming = { ...snap(), settings: { ...DEFAULT_SETTINGS, autoResume: true } };
    expect(mergeSnapshots(local, incoming).settings.autoResume).toBe(false);
  });
});
