import { describe, expect, it } from "vitest";
import { demoSnapshot, isDemoData } from "../src/demo";
import { parseExport, exportSnapshot } from "../src/transfer";

describe("demoSnapshot", () => {
  const now = new Date(2024, 5, 1, 22).getTime();
  const demo = demoSnapshot(now);

  it("is deterministic and plausible", () => {
    expect(demoSnapshot(now)).toEqual(demo);
    expect(demo.sessions.length).toBeGreaterThan(40);
    expect(demo.diary.length).toBeGreaterThan(3);
    expect(demo.progress.some((p) => !p.completed)).toBe(true);
    expect(demo.sessions.every((s) => s.startedAt <= now)).toBe(true);
    expect(isDemoData(demo)).toBe(true);
  });

  it("passes import validation", () => {
    expect(parseExport(exportSnapshot(demo))).toEqual(demo);
  });
});
