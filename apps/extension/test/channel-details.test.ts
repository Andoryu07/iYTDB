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

describe("VideoChannelChecker", () => {
  it("moves videos saved under the wrong creator and confirms the rest", async () => {
    const { VideoChannelChecker } = await import("../src/channel-details");
    const store = new MemoryStore();
    await store.put("channels", { id: "UCright", name: "Right", handle: "@right", firstSeenAt: 1, updatedAt: 1 });
    await store.put("channels", { id: "UCwrong", name: "Wrong", handle: "@wrong", firstSeenAt: 1, updatedAt: 1 });
    const video = (id: string, channelId: string) => ({ id, title: id, channelId, durationSec: 60, kind: "video" as const, firstSeenAt: 1, updatedAt: 1 });
    await store.putMany("videos", [video("ok_________", "UCright"), video("misfiled___", "UCwrong"), video("newcreator_", "UCwrong"), video("deleted____", "UCwrong")]);
    await store.put("sessions", { id: "s1", videoId: "misfiled___", channelId: "UCwrong", startedAt: 1, endedAt: 2, watchedSec: 1, startPositionSec: 0, endPositionSec: 1 });

    const embeds: Record<string, { author_name: string; author_url: string } | null> = {
      ok_________: { author_name: "Right", author_url: "https://www.youtube.com/@right" },
      misfiled___: { author_name: "Right", author_url: "https://www.youtube.com/@right" },
      newcreator_: { author_name: "Someone New", author_url: "https://www.youtube.com/@someonenew" },
      deleted____: null,
    };
    const checker = new VideoChannelChecker(store, async (id) => embeds[id] ?? null, 0);
    expect(await checker.run()).toBe(2);

    expect((await store.get("videos", "ok_________"))!.channelId).toBe("UCright");
    expect((await store.get("videos", "misfiled___"))!.channelId).toBe("UCright");
    expect((await store.get("sessions", "s1"))!.channelId).toBe("UCright");
    expect((await store.get("videos", "newcreator_"))!.channelId).toBe("@someonenew");
    expect(await store.get("channels", "@someonenew")).toMatchObject({ name: "Someone New", handle: "@someonenew" });
    expect((await store.get("videos", "deleted____"))!.channelId).toBe("UCwrong");
    expect((await store.getAll("videos")).every((v) => v.channelCheckedAt)).toBe(true);
    expect(await checker.run()).toBe(0);
  });
});

describe("VideoChannelChecker handles", () => {
  it("learns the handle of a correctly filed creator", async () => {
    const { VideoChannelChecker } = await import("../src/channel-details");
    const store = new MemoryStore();
    await store.put("channels", { id: "UCgame", name: "GamePsych", firstSeenAt: 1, updatedAt: 1 });
    await store.put("videos", { id: "detroit____", title: "Detroit", channelId: "UCgame", durationSec: 893, kind: "video", firstSeenAt: 1, updatedAt: 1 });
    const checker = new VideoChannelChecker(store, async () => ({ author_name: "GamePsych", author_url: "https://www.youtube.com/@GamePsychYT" }), 0);
    expect(await checker.run()).toBe(0);
    expect(await store.get("channels", "UCgame")).toMatchObject({ handle: "@GamePsychYT" });
    expect((await store.get("videos", "detroit____"))!.channelId).toBe("UCgame");
  });
});
