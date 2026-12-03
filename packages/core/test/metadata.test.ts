import { describe, expect, it } from "vitest";
import { MetadataWriter, type VideoInfo } from "../src/metadata";
import { MemoryStore } from "../src/storage/memory";

const base: VideoInfo = { videoId: "v1xxxxxxxxx", title: "One", durationSec: 100, kind: "video", channelId: "@maker", channelName: "Maker", channelHandle: "@maker" };

describe("MetadataWriter", () => {
  it("merges a creator stored under its handle once the channel id is known", async () => {
    const store = new MemoryStore();
    const writer = new MetadataWriter(store);
    await writer.save(base, 10);
    await store.put("sessions", { id: "s1", videoId: "v1xxxxxxxxx", channelId: "@maker", startedAt: 1, endedAt: 2, watchedSec: 5, startPositionSec: 0, endPositionSec: 5 });

    await writer.save({ ...base, videoId: "v2xxxxxxxxx", title: "Two", channelId: "UCmaker", channelAvatarUrl: "https://yt3/a.jpg" }, 20);

    expect(await store.get("channels", "@maker")).toBeUndefined();
    expect(await store.get("channels", "UCmaker")).toMatchObject({ name: "Maker", handle: "@maker", firstSeenAt: 10, avatarUrl: "https://yt3/a.jpg" });
    expect((await store.get("videos", "v1xxxxxxxxx"))!.channelId).toBe("UCmaker");
    expect((await store.get("sessions", "s1"))!.channelId).toBe("UCmaker");
  });

  it("files handle-only videos under a known channel id", async () => {
    const store = new MemoryStore();
    await store.put("channels", { id: "UCmaker", name: "Maker", handle: "@Maker", firstSeenAt: 1, updatedAt: 1 });
    const writer = new MetadataWriter(store);
    const { video, channel } = await writer.save(base, 5);
    expect(video.channelId).toBe("UCmaker");
    expect(channel.firstSeenAt).toBe(1);
    expect(await store.get("channels", "@maker")).toBeUndefined();
  });

  it("keeps known titles and durations when new info lacks them", async () => {
    const store = new MemoryStore();
    const writer = new MetadataWriter(store);
    await writer.save({ ...base, channelId: "UCmaker" }, 1);
    const { video } = await writer.save({ ...base, channelId: "UCmaker", title: "", durationSec: 0 }, 2);
    expect(video).toMatchObject({ title: "One", durationSec: 100, firstSeenAt: 1, updatedAt: 2 });
  });
});

describe("candidateToInfo", () => {
  it("prefers the channel id and falls back to the handle", async () => {
    const { candidateToInfo } = await import("../src/metadata");
    expect(candidateToInfo({ videoId: "v", title: "T", durationSec: 5, channelId: "UC1", channelName: "N", channelHandle: "@n" })).toMatchObject({ channelId: "UC1", channelHandle: "@n", kind: "video" });
    expect(candidateToInfo({ videoId: "v", title: "T", durationSec: 5, channelHandle: "@n" })).toMatchObject({ channelId: "@n", channelName: "@n" });
    expect(candidateToInfo({ videoId: "v", title: "T", durationSec: 5 })).toMatchObject({ channelId: "unknown", channelName: "Unknown channel" });
  });
});
