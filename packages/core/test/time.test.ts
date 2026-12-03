import { describe, expect, it } from "vitest";
import { addDays, formatDuration, formatTimestamp, parseTimestamp, toDayKey, toMonthKey } from "../src/time";

describe("formatTimestamp", () => {
  it("formats minutes and seconds", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(754)).toBe("12:34");
  });
  it("adds hours when needed", () => {
    expect(formatTimestamp(3754)).toBe("1:02:34");
  });
  it("clamps negatives and drops fractions", () => {
    expect(formatTimestamp(-5)).toBe("0:00");
    expect(formatTimestamp(61.9)).toBe("1:01");
  });
});

describe("formatDuration", () => {
  it("uses the largest sensible units", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(60)).toBe("1m");
    expect(formatDuration(285)).toBe("4m 45s");
    expect(formatDuration(3720)).toBe("1h 2m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(90000)).toBe("1d 1h");
    expect(formatDuration(86400)).toBe("1d");
  });
});

describe("day keys", () => {
  it("formats local days and months", () => {
    const ts = new Date(2024, 0, 5, 23, 59).getTime();
    expect(toDayKey(ts)).toBe("2024-01-05");
    expect(toMonthKey(ts)).toBe("2024-01");
  });
  it("adds days across month and year boundaries", () => {
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });
});

describe("parseTimestamp", () => {
  it("parses all supported forms", () => {
    expect(parseTimestamp("75")).toBe(75);
    expect(parseTimestamp("12:34")).toBe(754);
    expect(parseTimestamp("1:02:34")).toBe(3754);
  });
  it("rejects garbage", () => {
    expect(parseTimestamp("abc")).toBeNull();
    expect(parseTimestamp("1:2:3:4")).toBeNull();
    expect(parseTimestamp("")).toBeNull();
  });
});
