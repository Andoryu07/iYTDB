import { MemoryStore } from "@iytdb/core";
import { describe, expect, it } from "vitest";
import { ChannelDetailsFiller, parseChannelPage } from "../src/channel-details";

const page = (id: string, name: string) => `<html><head>
<meta property="og:title" content="${name}">
<meta property="og:image" content="https://yt3.googleusercontent.com/abc=s900-c-k-c0x00ffffff-no-rj">
<link rel="canonical" href="https://www.youtube.com/channel/${id}">
<meta itemprop="identifier" content="${id}">
</head></html>`;

describe("parseChannelPage", () => {
  it("reads id, name and a resized avatar", () => {
    expect(parseChannelPage(page("UCabcdefghijklmnop", "Tom &amp; Jerry"))).toEqual({
      channelId: "UCabcdefghijklmnop",
      name: "Tom & Jerry",
      avatarUrl: "https://yt3.googleusercontent.com/abc=s176-c-k-c0x00ffffff-no-rj",
    });
  });
  it("returns nothing for unrelated pages", () => {
    expect(parseChannelPage("<html>consent</html>")).toEqual({});
  });
});

describe("ChannelDetailsFiller", () => {
  it("fills avatars and resolves handle-only creators", async () => {
    const store = new MemoryStore();
    await store.put("channels", { id: "UCaaaaaaaaaaaaaaaa", name: "Known", firstSeenAt: 5, updatedAt: 5 });
    await store.put("channels", { id: "@maker", name: "Maker", firstSeenAt: 3, updatedAt: 3 });
    await store.put("videos", { id: "v1", title: "v", channelId: "@maker", durationSec: 1, kind: "video", firstSeenAt: 1, updatedAt: 1 });
    const fetched: string[] = [];
    const filler = new ChannelDetailsFiller(
      store,
      async (url) => {
        fetched.push(url);
        return url.includes("@maker") ? page("UCmmmmmmmmmmmmmmmm", "Maker") : page("UCaaaaaaaaaaaaaaaa", "Known");
      },
      0,
    );
    await filler.schedule();

    expect(fetched).toEqual(["https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaa", "https://www.youtube.com/@maker"]);
    expect((await store.get("channels", "UCaaaaaaaaaaaaaaaa"))!.avatarUrl).toContain("=s176");
    expect(await store.get("channels", "@maker")).toBeUndefined();
    expect(await store.get("channels", "UCmmmmmmmmmmmmmmmm")).toMatchObject({ name: "Maker", handle: "@maker", firstSeenAt: 3 });
    expect((await store.get("videos", "v1"))!.channelId).toBe("UCmmmmmmmmmmmmmmmm");

    // Checked channels are not fetched again right away.
    fetched.length = 0;
    await filler.schedule();
    expect(fetched).toEqual([]);
  });
});
