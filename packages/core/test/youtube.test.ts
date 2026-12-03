import { describe, expect, it } from "vitest";
import { channelUrl, parseStartParam, parseVideoUrl, videoUrl } from "../src/youtube";

describe("parseVideoUrl", () => {
  it("handles watch urls on desktop and mobile", () => {
    expect(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ", kind: "video" });
    expect(parseVideoUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42")).toEqual({
      videoId: "dQw4w9WgXcQ",
      kind: "video",
      startSec: 42,
    });
  });
  it("handles shorts, live, embed and youtu.be", () => {
    expect(parseVideoUrl("https://www.youtube.com/shorts/abcdefghijk")?.kind).toBe("short");
    expect(parseVideoUrl("https://www.youtube.com/live/abcdefghijk")?.kind).toBe("live");
    expect(parseVideoUrl("https://www.youtube.com/embed/abcdefghijk")?.videoId).toBe("abcdefghijk");
    expect(parseVideoUrl("https://youtu.be/abcdefghijk?t=1m5s")).toEqual({ videoId: "abcdefghijk", kind: "video", startSec: 65 });
  });
  it("rejects non-video pages and other hosts", () => {
    expect(parseVideoUrl("https://www.youtube.com/")).toBeNull();
    expect(parseVideoUrl("https://www.youtube.com/@creator")).toBeNull();
    expect(parseVideoUrl("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseVideoUrl("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(parseVideoUrl("not a url")).toBeNull();
  });
});

describe("parseStartParam", () => {
  it("parses seconds and h/m/s notation", () => {
    expect(parseStartParam("90")).toBe(90);
    expect(parseStartParam("1h2m3s")).toBe(3723);
    expect(parseStartParam("2m")).toBe(120);
    expect(parseStartParam("nope")).toBeUndefined();
    expect(parseStartParam(null)).toBeUndefined();
  });
});

describe("url builders", () => {
  it("builds watch and channel urls", () => {
    expect(videoUrl("dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(videoUrl("dQw4w9WgXcQ", 75.6)).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=75s");
    expect(channelUrl("@creator")).toBe("https://www.youtube.com/@creator");
    expect(channelUrl("UC123")).toBe("https://www.youtube.com/channel/UC123");
  });
});
