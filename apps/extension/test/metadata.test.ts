// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildVideoInfo, isComplete, parseChannelHref, readDomInfo } from "../src/content/metadata";

describe("parseChannelHref", () => {
  it("recognises channel ids and handles", () => {
    expect(parseChannelHref("/channel/UCabcdefghijklmnopqrstuv")).toEqual({ channelId: "UCabcdefghijklmnopqrstuv" });
    expect(parseChannelHref("https://www.youtube.com/@Some%20One/videos")).toEqual({ handle: "@Some One" });
    expect(parseChannelHref("/watch?v=x")).toEqual({});
    expect(parseChannelHref(undefined)).toEqual({});
  });
});

describe("readDomInfo", () => {
  it("reads the desktop watch page", () => {
    document.body.innerHTML = `
      <ytd-watch-metadata>
        <h1> My video </h1>
        <ytd-video-owner-renderer>
          <div id="avatar"><img src="https://yt3.ggpht.com/avatar.jpg"></div>
          <ytd-channel-name><a href="/@creator">Creator</a></ytd-channel-name>
        </ytd-video-owner-renderer>
      </ytd-watch-metadata>`;
    expect(readDomInfo(document)).toEqual({
      title: "My video",
      channelName: "Creator",
      channelHref: "/@creator",
      avatarUrl: "https://yt3.ggpht.com/avatar.jpg",
    });
  });

  it("reads the mobile site", () => {
    document.body.innerHTML = `
      <h2 class="slim-video-information-title">Mobile video</h2>
      <ytm-slim-owner-renderer><a href="/channel/UCabcdefghijklmnopqrstuv"><span class="slim-owner-channel-name">Mobile Creator</span></a></ytm-slim-owner-renderer>`;
    expect(readDomInfo(document)).toMatchObject({
      title: "Mobile video",
      channelName: "Mobile Creator",
      channelHref: "/channel/UCabcdefghijklmnopqrstuv",
    });
  });
});

describe("buildVideoInfo", () => {
  const url = { videoId: "abcdefghijk", kind: "video" as const };

  it("prefers player data", () => {
    const info = buildVideoInfo(
      url,
      { videoId: "abcdefghijk", title: "T", author: "A", channelId: "UC1", lengthSeconds: 300, category: "Gaming" },
      { title: "dom", channelName: "A", channelHref: "/@handle" },
      299.5,
    );
    expect(info).toMatchObject({ title: "T", channelId: "UC1", channelName: "A", channelHandle: "@handle", durationSec: 300, category: "Gaming" });
    expect(isComplete(info)).toBe(true);
  });

  it("falls back to the page and media element", () => {
    const info = buildVideoInfo(url, null, { channelName: "Creator", channelHref: "/@creator" }, 125.4, "(3) Cool video - YouTube");
    expect(info).toMatchObject({
      title: "Cool video",
      channelId: "@creator",
      channelName: "Creator",
      durationSec: 125,
      thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg",
    });
  });

  it("marks live streams and incomplete info", () => {
    const info = buildVideoInfo(url, { videoId: "abcdefghijk", isLive: true }, {}, Infinity);
    expect(info.kind).toBe("live");
    expect(info.durationSec).toBe(0);
    expect(info.channelName).toBe("Unknown channel");
    expect(isComplete(info)).toBe(false);
    expect(isComplete({ ...info, channelId: "UC1" })).toBe(true);
  });
});

describe("stale page data after in-page navigation", () => {
  const url = { videoId: "abcdefghijk", kind: "video" as const };
  const staleDom = { title: "Previous video", channelName: "Previous Creator", channelHref: "/@previous", avatarUrl: "https://yt3.ggpht.com/prev=s48-c" };

  it("ignores the page's channel when it disagrees with the player", () => {
    const info = buildVideoInfo(url, { videoId: "abcdefghijk", title: "New video", author: "GamePsych" }, staleDom, 600);
    expect(info.channelId).toBe("unknown");
    expect(info.channelName).toBe("GamePsych");
    expect(info.channelAvatarUrl).toBeUndefined();
    expect(isComplete(info)).toBe(false);
  });

  it("uses the page's channel when the names agree", () => {
    const info = buildVideoInfo(url, { videoId: "abcdefghijk", author: "Previous Creator" }, staleDom, 600);
    expect(info.channelId).toBe("@previous");
  });

  it("always prefers the player's channel id", () => {
    const info = buildVideoInfo(url, { videoId: "abcdefghijk", author: "GamePsych", channelId: "UCgame" }, staleDom, 600);
    expect(info).toMatchObject({ channelId: "UCgame", channelName: "GamePsych" });
    expect(info.channelHandle).toBeUndefined();
  });
});
