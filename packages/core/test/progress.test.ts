import { describe, expect, it } from "vitest";
import { continueWatching, isCompleted, makeProgress, progressFraction, resumeDecision } from "../src/progress";
import { DEFAULT_SETTINGS, type Progress } from "../src/types";

describe("isCompleted", () => {
  it("needs 95% for short videos", () => {
    expect(isCompleted(25, 30)).toBe(false);
    expect(isCompleted(29, 30)).toBe(true);
  });
  it("treats the end screen of longer videos as finished", () => {
    expect(isCompleted(570, 600)).toBe(true); // 95%
    expect(isCompleted(3585, 3600)).toBe(true); // 15s left of an hour
    expect(isCompleted(3000, 3600)).toBe(false);
  });
  it("is false for unknown durations", () => {
    expect(isCompleted(100, 0)).toBe(false);
    expect(isCompleted(100, NaN)).toBe(false);
  });
});

describe("makeProgress / progressFraction", () => {
  it("rounds and marks completion", () => {
    const p = makeProgress("v", 123.7, 599.6, 1);
    expect(p).toEqual({ videoId: "v", positionSec: 123, durationSec: 600, completed: false, updatedAt: 1 });
    expect(progressFraction(p)).toBeCloseTo(0.205);
    expect(progressFraction(makeProgress("v", 590, 600, 1))).toBe(1);
  });
});

describe("resumeDecision", () => {
  const p = (positionSec: number, extra: Partial<Progress> = {}): Progress => ({
    videoId: "v",
    positionSec,
    durationSec: 600,
    completed: false,
    updatedAt: 0,
    ...extra,
  });

  it("offers to resume slightly before the saved point", () => {
    expect(resumeDecision(p(300), DEFAULT_SETTINGS)).toEqual({ resume: true, positionSec: 297 });
  });
  it("does not resume near the start, after finishing, or when disabled", () => {
    expect(resumeDecision(p(10), DEFAULT_SETTINGS).resume).toBe(false);
    expect(resumeDecision(p(300, { completed: true }), DEFAULT_SETTINGS).resume).toBe(false);
    expect(resumeDecision(p(300), { ...DEFAULT_SETTINGS, resumeEnabled: false }).resume).toBe(false);
    expect(resumeDecision(undefined, DEFAULT_SETTINGS).resume).toBe(false);
  });
  it("lets an explicit ?t= win", () => {
    expect(resumeDecision(p(300), DEFAULT_SETTINGS, 42).resume).toBe(false);
  });
});

describe("continueWatching", () => {
  it("lists unfinished videos, most recent first", () => {
    const list = continueWatching([
      { videoId: "a", positionSec: 100, durationSec: 600, completed: false, updatedAt: 1 },
      { videoId: "b", positionSec: 100, durationSec: 600, completed: true, updatedAt: 3 },
      { videoId: "c", positionSec: 5, durationSec: 600, completed: false, updatedAt: 4 },
      { videoId: "d", positionSec: 200, durationSec: 600, completed: false, updatedAt: 2 },
    ]);
    expect(list.map((p) => p.videoId)).toEqual(["d", "a"]);
  });
});
