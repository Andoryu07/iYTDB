import { parseVideoUrl, WatchTracker, type ParsedVideoUrl, type VideoInfo, type WatchSession } from "@iytdb/core";
import { sendToBackground, type BudgetReminder, type OpenVideoResponse } from "../messages";
import { buildVideoInfo, isComplete, readDomInfo } from "./metadata";
import { findVideoElement, isAdShowing, isMiniplayerActive, readSample, waitFor } from "./player";
import { CONTENT_SOURCE, isBridgeMessage, type ContentRequest, type RawPlayerInfo } from "./protocol";

const SAMPLE_MS = 1000;
const HEARTBEAT_MS = 10_000;
const METADATA_TIMEOUT_MS = 15_000;

/** Asks the page-world bridge for the player's info about a video. */
function requestPlayerInfo(videoId: string, timeoutMs = 1000): Promise<RawPlayerInfo | null> {
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !isBridgeMessage(event.data) || event.data.info.videoId !== videoId) return;
      cleanup();
      resolve(event.data.info);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    const request: ContentRequest = { source: CONTENT_SOURCE, type: "get-player-info", videoId };
    window.postMessage(request, window.location.origin);
  });
}

export interface WatchHooks {
  /** Called once the video is identified and the background answered. */
  onOpen?(watch: Watch, response: OpenVideoResponse): void;
  /** Called when today's watch time has passed the daily budget. */
  onBudgetReminder?(watch: Watch, reminder: BudgetReminder): void;
  /** Called when the video reaches its end (after autoplay was stopped). */
  onVideoEnd?(watch: Watch): void;
}

/** Tracks one opened video from load until the user navigates away. */
export class Watch {
  readonly url: ParsedVideoUrl;
  info: VideoInfo | null = null;
  video: HTMLVideoElement | null = null;
  private tracker: WatchTracker | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastSampleAt = 0;
  private lastHeartbeatAt = 0;
  private lastContentPosition = 0;
  private stopped = false;
  private readonly onMediaEvent = () => this.sample(true);
  private readonly onTimeUpdate = () => {
    this.checkEnd();
    this.sample(false);
  };
  private readonly onEnded = () => this.handleEnd(true);
  private askAtEnd = false;
  private endHandled = false;

  constructor(
    url: ParsedVideoUrl,
    private readonly hooks: WatchHooks = {},
  ) {
    this.url = url;
  }

  get isStopped(): boolean {
    return this.stopped;
  }

  async start(): Promise<void> {
    const video = await waitFor(() => findVideoElement(), METADATA_TIMEOUT_MS);
    if (!video || this.stopped) return;
    this.video = video;

    const info = await this.resolveInfo(video);
    if (!info || this.stopped) return;
    this.info = info;

    let response: OpenVideoResponse;
    try {
      response = await sendToBackground({ type: "video:open", info, ...this.requestedStart() });
    } catch (err) {
      console.warn("[iYTDB] could not reach the extension", err);
      return;
    }
    if (this.stopped) return;
    if (info.kind === "short" && !response.settings.trackShorts) return;

    this.tracker = new WatchTracker({ videoId: info.videoId, channelId: info.channelId });
    for (const ev of ["play", "playing", "pause", "ended", "seeked", "ratechange", "waiting"]) {
      video.addEventListener(ev, this.onMediaEvent);
    }
    video.addEventListener("timeupdate", this.onTimeUpdate);
    video.addEventListener("ended", this.onEnded);
    this.askAtEnd = response.settings.askToLogAtEnd !== false && info.kind === "video";
    this.timer = setInterval(() => this.sample(false), SAMPLE_MS);
    this.lastHeartbeatAt = Date.now();
    this.sample(true);
    this.hooks.onOpen?.(this, response);
    if (!info.channelAvatarUrl) this.retryAvatar([3000, 8000, 15000]);
  }

  /** Profile pictures load lazily; look again a little later and save it when found. */
  private retryAvatar(delays: number[]): void {
    const [delay, ...rest] = delays;
    if (delay === undefined) return;
    setTimeout(async () => {
      if (this.stopped || !this.info || !this.video || !this.isStillCurrent()) return;
      const raw = await requestPlayerInfo(this.url.videoId);
      const fresh = buildVideoInfo(this.url, raw, readDomInfo(document), this.video.duration, document.title);
      if (fresh.channelAvatarUrl && fresh.channelId === this.info.channelId) {
        this.info = { ...this.info, channelAvatarUrl: fresh.channelAvatarUrl };
        sendToBackground({ type: "video:metadata", info: this.info }).catch(() => undefined);
      } else {
        this.retryAvatar(rest);
      }
    }, delay);
  }

  /** Stops tracking and flushes what has been watched. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.video) {
      for (const ev of ["play", "playing", "pause", "ended", "seeked", "ratechange", "waiting"]) {
        this.video.removeEventListener(ev, this.onMediaEvent);
      }
      this.video.removeEventListener("timeupdate", this.onTimeUpdate);
      this.video.removeEventListener("ended", this.onEnded);
    }
    if (this.tracker) {
      // No fresh sample here: YouTube reuses the <video> element, so by now it
      // may already be playing the next video. Finish from the last sample.
      this.tracker.finish(Date.now());
      this.flush();
    }
  }

  /**
   * Sends the latest state now (e.g. when the tab is hidden). Nothing is sent
   * until the video has actually played, so merely opening a video does not
   * overwrite its saved resume point.
   */
  flush(): void {
    if (!this.tracker || !this.info) return;
    this.lastHeartbeatAt = Date.now();
    const current = this.tracker.current();
    const sessions: WatchSession[] = [...this.tracker.drainClosed(), ...(current ? [current] : [])];
    for (const session of sessions) {
      sendToBackground({ type: "video:heartbeat", info: this.info, session, positionSec: this.lastContentPosition })
        .then((res) => {
          if (res?.reminder && !this.stopped) this.hooks.onBudgetReminder?.(this, res.reminder);
        })
        .catch((err: unknown) => console.warn("[iYTDB] heartbeat failed", err));
    }
  }

  seek(positionSec: number): void {
    if (this.video) this.video.currentTime = positionSec;
  }

  /**
   * Just before the video ends, pause it so YouTube's autoplay (or the next
   * playlist item) never starts, then let the page offer to log the video.
   */
  private checkEnd(): void {
    const video = this.video;
    if (!this.askAtEnd || !video || isAdShowing(video) || !this.isStillCurrent()) return;
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - video.currentTime;
    if (remaining > 3) this.endHandled = false; // watched again from earlier on
    if (!this.endHandled && !video.paused && remaining <= 0.6) {
      video.pause();
      this.handleEnd(false);
    }
  }

  private handleEnd(endedEvent: boolean): void {
    if (!this.askAtEnd || this.endHandled || this.stopped) return;
    this.endHandled = true;
    if (endedEvent) {
      // We missed the moment before the end: cancel YouTube's autoplay countdown instead.
      document.querySelector<HTMLElement>(".ytp-autonav-endscreen-upnext-cancel-button, .ytp-upnext-cancel-button")?.click();
    }
    this.sample(true);
    this.hooks.onVideoEnd?.(this);
  }

  /** False once the page has moved on to another video (outside the miniplayer). */
  private isStillCurrent(): boolean {
    const parsed = parseVideoUrl(location.href);
    return parsed ? parsed.videoId === this.url.videoId : isMiniplayerActive();
  }

  private sample(force: boolean): void {
    if (!this.tracker || !this.video || !this.isStillCurrent()) return;
    const now = Date.now();
    if (!force && now - this.lastSampleAt < SAMPLE_MS - 50) return;
    this.lastSampleAt = now;
    const sample = readSample(this.video, this.lastContentPosition, now);
    this.lastContentPosition = sample.positionSec;
    this.tracker.update(sample);
    const pausedNow = force && !sample.playing;
    if (pausedNow || now - this.lastHeartbeatAt >= HEARTBEAT_MS) this.flush();
  }

  private requestedStart(): { requestedStartSec?: number } {
    return this.url.startSec !== undefined ? { requestedStartSec: this.url.startSec } : {};
  }

  /** Waits until the player and page agree on what is being watched. */
  private async resolveInfo(video: HTMLVideoElement): Promise<VideoInfo | null> {
    const deadline = Date.now() + METADATA_TIMEOUT_MS;
    let best: VideoInfo | null = null;
    while (!this.stopped && Date.now() < deadline) {
      const raw = await requestPlayerInfo(this.url.videoId);
      best = buildVideoInfo(this.url, raw, readDomInfo(document), video.duration, document.title);
      // Prefer waiting for the player's own channel id; accept page data only late.
      const late = Date.now() > deadline - METADATA_TIMEOUT_MS / 3;
      if (raw && isComplete(best) && (raw.channelId || late)) return best;
      await new Promise((r) => setTimeout(r, 500));
    }
    return best && isComplete(best) ? best : null;
  }
}
