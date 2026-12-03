import { createId } from "./id";
import type { WatchSession } from "./types";

/** A reading of the player's state, taken periodically or on media events. */
export interface PlaybackSample {
  /** Wall clock time of the reading (epoch ms). */
  at: number;
  positionSec: number;
  durationSec: number;
  playing: boolean;
  playbackRate?: number;
}

export interface TrackerOptions {
  videoId: string;
  channelId: string;
  device?: string;
  /**
   * Gaps between samples longer than this are not trusted as-is (the tab may
   * have been throttled or the machine asleep). For those, the time credited
   * is derived from how far the playhead actually moved.
   */
  maxSampleGapSec?: number;
  /** A pause longer than this closes the session; resuming starts a new one. */
  idleTimeoutSec?: number;
  createId?: () => string;
}

/**
 * Turns a stream of playback samples for one video into watch sessions,
 * counting only time during which the video was actually playing.
 */
export class WatchTracker {
  private readonly opts: Required<Omit<TrackerOptions, "device">> & { device?: string };
  private session: WatchSession | null = null;
  private last: PlaybackSample | null = null;
  private pausedSince: number | null = null;
  private readonly closed: WatchSession[] = [];

  constructor(options: TrackerOptions) {
    this.opts = {
      maxSampleGapSec: 15,
      idleTimeoutSec: 30 * 60,
      createId: () => createId("s_"),
      ...options,
    };
  }

  get videoId(): string {
    return this.opts.videoId;
  }

  /** Feed a new sample. */
  update(sample: PlaybackSample): void {
    const last = this.last;
    this.last = sample;

    if (this.session && last?.playing) {
      this.session.watchedSec += this.credit(last, sample);
      this.session.endedAt = sample.at;
    }

    if (this.session) {
      this.session.endPositionSec = sample.positionSec;
    }

    if (sample.playing) {
      this.pausedSince = null;
      if (!this.session) this.open(sample);
    } else {
      this.pausedSince ??= sample.at;
      if (this.session && sample.at - this.pausedSince >= this.opts.idleTimeoutSec * 1000) {
        this.close();
      }
    }
  }

  /** The session in progress, if any (a copy, safe to persist). */
  current(): WatchSession | null {
    return this.session ? { ...this.session, watchedSec: round(this.session.watchedSec) } : null;
  }

  /** Ends the current session (video changed, tab closed...). */
  finish(at?: number): WatchSession | null {
    if (this.session && this.last?.playing && at !== undefined && at > this.last.at) {
      this.update({ ...this.last, at, playing: false });
    }
    return this.close();
  }

  /** Sessions closed since the last call to this method. */
  drainClosed(): WatchSession[] {
    return this.closed.splice(0, this.closed.length);
  }

  private open(sample: PlaybackSample): void {
    this.session = {
      id: this.opts.createId(),
      videoId: this.opts.videoId,
      channelId: this.opts.channelId,
      startedAt: sample.at,
      endedAt: sample.at,
      watchedSec: 0,
      startPositionSec: sample.positionSec,
      endPositionSec: sample.positionSec,
      ...(this.opts.device ? { device: this.opts.device } : {}),
    };
  }

  private close(): WatchSession | null {
    const done = this.current();
    this.session = null;
    if (done) this.closed.push(done);
    return done;
  }

  private credit(prev: PlaybackSample, next: PlaybackSample): number {
    const wall = (next.at - prev.at) / 1000;
    if (wall <= 0) return 0;
    if (wall <= this.opts.maxSampleGapSec) return wall;
    const rate = prev.playbackRate && prev.playbackRate > 0 ? prev.playbackRate : 1;
    const moved = (next.positionSec - prev.positionSec) / rate;
    return Math.min(Math.max(moved, 0), wall);
  }
}

const round = (n: number) => Math.round(n * 10) / 10;
