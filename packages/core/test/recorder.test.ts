import { beforeEach, describe, expect, it } from "vitest";
import { Recorder, type VideoInfo } from "../src/recorder";
import { MemoryStore } from "../src/storage/memory";
import type { WatchSession } from "../src/types";

const info: VideoInfo = {
  videoId: "abcdefghijk",
  title: "A video",
  durationSec: 600,
  kind: "video",
  channelId: "UC1",
  channelName: "Creator",
  channelHandle: "@creator",
};

const session = (watchedSec: number, endPositionSec: number): WatchSession => ({
  id: "s1",
  videoId: info.videoId,
  channelId: info.channelId,
  startedAt: 0,
  endedAt: watchedSec * 1000,
  watchedSec,
  startPositionSec: 0,
  endPositionSec,
});

describe("Recorder", () => {
  let store: MemoryStore;
  let now: number;
  let recorder: Recorder;

  beforeEach(() => {
    store = new MemoryStore();
    now = new Date(2024, 4, 1, 12).getTime();
    recorder = new Recorder(store, () => now);
  });

  it("stores channel and video metadata on open, keeping first seen times", async () => {
    await recorder.openVideo(info);
    const first = now;
    now += 1000;
    await recorder.openVideo({ ...info, title: "Renamed" });
    expect(await store.get("channels", "UC1")).toMatchObject({ name: "Creator", handle: "@creator", firstSeenAt: first, updatedAt: now });
    expect(await store.get("videos", info.videoId)).toMatchObject({ title: "Renamed", durationSec: 600, firstSeenAt: first });
  });

  it("offers to resume a previously saved position", async () => {
    expect((await recorder.openVideo(info)).resume).toBe(false);
    await recorder.heartbeat(info, session(200, 200), 200);
    expect(await recorder.openVideo(info)).toEqual({ resume: true, positionSec: 197 });
    expect((await recorder.openVideo(info, 10)).resume).toBe(false);
  });

  it("upserts the same session on every heartbeat", async () => {
    await recorder.heartbeat(info, session(10, 10), 10);
    await recorder.heartbeat(info, session(20, 20), 20);
    const sessions = await store.getAll("sessions");
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.watchedSec).toBe(20);
  });

  it("skips empty sessions", async () => {
    await recorder.heartbeat(info, session(0, 0), 0);
    expect(await store.getAll("sessions")).toHaveLength(0);
  });

  it("logs a diary entry once when the video is finished", async () => {
    const r1 = await recorder.heartbeat(info, session(580, 590), 590);
    expect(r1!.progress.completed).toBe(true);
    expect(r1!.diaryEntry).toMatchObject({ videoId: info.videoId, watchedOn: "2024-05-01", auto: true, rewatch: false });
    const r2 = await recorder.heartbeat(info, session(585, 595), 595);
    expect(r2!.diaryEntry).toBeUndefined();
    expect(await store.getAll("diary")).toHaveLength(1);
  });

  it("logs a rewatch on a later day", async () => {
    await recorder.heartbeat(info, session(580, 590), 590);
    now += 2 * 86_400_000;
    await recorder.heartbeat(info, session(100, 100), 100);
    const r = await recorder.heartbeat(info, session(580, 590), 590);
    expect(r!.diaryEntry).toMatchObject({ watchedOn: "2024-05-03", rewatch: true });
  });

  it("never offers resuming or auto-logs Shorts", async () => {
    const short = { ...info, kind: "short" as const, durationSec: 40 };
    await recorder.heartbeat(short, session(20, 20), 20);
    expect((await recorder.openVideo(short)).resume).toBe(false);
    const r = await recorder.heartbeat(short, session(40, 39), 39);
    expect(r!.progress.completed).toBe(true);
    expect(r!.diaryEntry).toBeUndefined();
  });

  it("respects the autoDiary and trackShorts settings", async () => {
    const settings = await store.getSettings();
    await store.putSettings({ ...settings, autoDiary: false, trackShorts: false });
    const r = await recorder.heartbeat(info, session(580, 590), 590);
    expect(r!.diaryEntry).toBeUndefined();
    expect(await recorder.heartbeat({ ...info, kind: "short" }, session(10, 10), 10)).toBeNull();
  });
});
