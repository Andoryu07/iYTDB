// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { channelFromUrl, parseVideoCount, readChannelPage } from "../src/content/channel-info";

describe("channelFromUrl", () => {
  it("recognises channel pages", () => {
    expect(channelFromUrl("https://www.youtube.com/@GamePsych")).toEqual({ handle: "@GamePsych" });
    expect(channelFromUrl("https://www.youtube.com/@GamePsych/videos")).toEqual({ handle: "@GamePsych" });
    expect(channelFromUrl("https://m.youtube.com/channel/UCabcdefghij")).toEqual({ channelId: "UCabcdefghij" });
    expect(channelFromUrl("https://www.youtube.com/c/legacy")).toEqual({});
    expect(channelFromUrl("https://www.youtube.com/watch?v=x")).toBeNull();
    expect(channelFromUrl("https://example.com/@x")).toBeNull();
  });
});

describe("parseVideoCount", () => {
  it("reads exact and abbreviated counts", () => {
    expect(parseVideoCount("@GamePsych • 42.6K subscribers • 234 videos")).toEqual({ count: 234, approximate: false });
    expect(parseVideoCount("1,234 videos")).toEqual({ count: 1234, approximate: false });
    expect(parseVideoCount("1.2K videos")).toEqual({ count: 1200, approximate: true });
    expect(parseVideoCount("1 video")).toEqual({ count: 1, approximate: false });
    expect(parseVideoCount("42.6K subscribers")).toBeNull();
  });
});

describe("readChannelPage", () => {
  it("prefers YouTube's page data", () => {
    history.replaceState(null, "", "/@gamepsych");
    document.body.innerHTML = `<ytd-browse></ytd-browse>`;
    (document.querySelector("ytd-browse") as unknown as { data: unknown }).data = {
      metadata: { channelMetadataRenderer: { externalId: "UCgame", title: "GamePsych" } },
      header: { pageHeaderRenderer: { content: { metadata: { rows: [{ parts: [{ text: { content: "42.6K subscribers" } }, { text: { content: "187 videos" } }] }] } } } },
    };
    expect(readChannelPage()).toMatchObject({ channelId: "UCgame", name: "GamePsych", videoCount: 187, approximate: false });
  });

  it("falls back to the header text", () => {
    document.body.innerHTML = `<yt-page-header-view-model><h1>Maker</h1><div>@maker • 1.1K subscribers • 56 videos</div></yt-page-header-view-model>`;
    expect(readChannelPage()).toMatchObject({ name: "Maker", videoCount: 56 });
  });
});

describe("readChannelPage with large page data", () => {
  it("finds the channel id even when the metadata is buried among many other nodes", () => {
    document.body.innerHTML = `<ytd-browse></ytd-browse>`;
    const filler = Array.from({ length: 400 }, (_, i) => ({ item: { id: i, nested: { more: { text: "x" } } } }));
    (document.querySelector("ytd-browse") as unknown as { data: unknown }).data = {
      contents: { items: filler },
      header: { text: { content: "66 videos" } },
      metadata: { channelMetadataRenderer: { externalId: "UCgamepsych", title: "GamePsych" } },
      trackingParams: "x",
    };
    expect(readChannelPage()).toMatchObject({ channelId: "UCgamepsych", name: "GamePsych", videoCount: 66 });
  });
});
