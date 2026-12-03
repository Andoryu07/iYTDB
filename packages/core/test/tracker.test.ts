import { describe, expect, it } from "vitest";
import { WatchTracker, type PlaybackSample } from "../src/tracker";

let n = 0;
const make = (extra: Partial<ConstructorParameters<typeof WatchTracker>[0]> = {}) =>
  new WatchTracker({ videoId: "abcdefghijk", channelId: "UC1", createId: () => `s${++n}`, ...extra });

const T0 = 1_700_000_000_000;
const s = (sec: number, positionSec: number, playing = true, extra: Partial<PlaybackSample> = {}): PlaybackSample => ({
  at: T0 + sec * 1000,
  positionSec,
  durationSec: 600,
  playing,
  ...extra,
});

describe("WatchTracker", () => {
  it("does not open a session until playback starts", () => {
    const t = make();
    t.update(s(0, 0, false));
    expect(t.current()).toBeNull();
  });

  it("counts wall clock time while playing", () => {
    const t = make();
    for (let i = 0; i <= 10; i++) t.update(s(i, i));
    const cur = t.current()!;
    expect(cur.watchedSec).toBe(10);
    expect(cur.startPositionSec).toBe(0);
    expect(cur.endPositionSec).toBe(10);
    expect(cur.endedAt).toBe(T0 + 10_000);
  });

  it("ignores time spent paused", () => {
    const t = make();
    t.update(s(0, 0));
    t.update(s(5, 5));
    t.update(s(6, 6, false));
    t.update(s(60, 6, false));
    t.update(s(61, 6));
    t.update(s(65, 10));
    expect(t.current()!.watchedSec).toBe(10);
  });

  it("counts real time, not video time, when sped up", () => {
    const t = make();
    t.update(s(0, 0, true, { playbackRate: 2 }));
    t.update(s(10, 20, true, { playbackRate: 2 }));
    expect(t.current()!.watchedSec).toBe(10);
  });

  it("trusts playhead movement for long sample gaps", () => {
    const t = make();
    t.update(s(0, 0));
    // Throttled background tab: 60s gap, video advanced 60s.
    t.update(s(60, 60));
    expect(t.current()!.watchedSec).toBe(60);
    // Machine asleep for an hour, video did not move.
    t.update(s(3660, 60));
    expect(t.current()!.watchedSec).toBe(60);
  });

  it("closes the session after a long pause and opens a new one on resume", () => {
    const t = make({ idleTimeoutSec: 60 });
    t.update(s(0, 0));
    t.update(s(10, 10));
    t.update(s(11, 11, false));
    t.update(s(80, 11, false));
    expect(t.current()).toBeNull();
    const [closed] = t.drainClosed();
    expect(closed!.watchedSec).toBe(11);
    t.update(s(90, 11));
    t.update(s(95, 16));
    expect(t.current()!.watchedSec).toBe(5);
    expect(t.current()!.startPositionSec).toBe(11);
  });

  it("finish closes the session and credits time up to the end", () => {
    const t = make();
    t.update(s(0, 0));
    t.update(s(4, 4));
    const done = t.finish(T0 + 6000)!;
    expect(done.watchedSec).toBe(6);
    expect(t.current()).toBeNull();
    expect(t.finish()).toBeNull();
  });

  it("records the device label", () => {
    const t = make({ device: "Laptop" });
    t.update(s(0, 0));
    expect(t.current()!.device).toBe("Laptop");
  });
});
