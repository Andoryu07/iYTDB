import { createDiaryEntry, shouldAutoLog } from "./diary";
import { makeProgress, resumeDecision, type ResumeDecision } from "./progress";
import type { Store } from "./storage/store";
import { toDayKey } from "./time";
import type { Channel, DiaryEntry, Progress, Video, VideoKind, WatchSession } from "./types";

/** What the player page knows about the video being watched. */
export interface VideoInfo {
  videoId: string;
  title: string;
  durationSec: number;
  kind: VideoKind;
  channelId: string;
  channelName: string;
  channelHandle?: string;
  channelAvatarUrl?: string;
  thumbnailUrl?: string;
}

export interface HeartbeatResult {
  progress: Progress;
  /** Set when this heartbeat added a diary entry. */
  diaryEntry?: DiaryEntry;
}

/**
 * Applies tracker output to a store: keeps channel/video metadata fresh,
 * saves sessions and resume points, and logs finished videos in the diary.
 */
export class Recorder {
  constructor(
    private readonly store: Store,
    private readonly now: () => number = Date.now,
  ) {}

  /** Called when a video page is opened. Returns whether to offer resuming. */
  async openVideo(info: VideoInfo, requestedStartSec?: number): Promise<ResumeDecision> {
    await this.saveMetadata(info);
    const [settings, progress] = await Promise.all([this.store.getSettings(), this.store.get("progress", info.videoId)]);
    // Shorts loop and are too short to be worth resuming; live streams have no fixed timeline.
    if (info.kind !== "video") return { resume: false, positionSec: 0 };
    return resumeDecision(progress, settings, requestedStartSec);
  }

  /** Persists metadata, sessions and position. Safe to call repeatedly with the same session. */
  async heartbeat(info: VideoInfo, session: WatchSession | null, positionSec: number): Promise<HeartbeatResult | null> {
    const settings = await this.store.getSettings();
    if (info.kind === "short" && !settings.trackShorts) return null;

    const at = this.now();
    if (session && session.watchedSec > 0) await this.store.put("sessions", session);

    const progress = makeProgress(info.videoId, positionSec, info.durationSec, at);
    const previous = await this.store.get("progress", info.videoId);
    await this.store.put("progress", progress);

    const result: HeartbeatResult = { progress };
    const justFinished = progress.completed && !(previous?.completed && previous.updatedAt > at - 6 * 3600_000);
    // Shorts would flood the diary, so only regular videos and streams are logged automatically.
    if (justFinished && settings.autoDiary && info.kind !== "short") {
      const diary = await this.store.getAll("diary");
      const day = toDayKey(at);
      if (shouldAutoLog(diary, info.videoId, day)) {
        const entry = createDiaryEntry({ videoId: info.videoId, watchedOn: day, loggedAt: at, auto: true }, diary);
        await this.store.put("diary", entry);
        result.diaryEntry = entry;
      }
    }
    return result;
  }

  private async saveMetadata(info: VideoInfo): Promise<void> {
    const at = this.now();
    const [oldChannel, oldVideo] = await Promise.all([
      this.store.get("channels", info.channelId),
      this.store.get("videos", info.videoId),
    ]);

    const channel: Channel = {
      ...oldChannel,
      id: info.channelId,
      name: info.channelName || oldChannel?.name || info.channelId,
      firstSeenAt: oldChannel?.firstSeenAt ?? at,
      updatedAt: at,
    };
    if (info.channelHandle) channel.handle = info.channelHandle;
    if (info.channelAvatarUrl) channel.avatarUrl = info.channelAvatarUrl;

    const video: Video = {
      ...oldVideo,
      id: info.videoId,
      title: info.title || oldVideo?.title || info.videoId,
      channelId: info.channelId,
      durationSec: info.durationSec > 0 ? Math.round(info.durationSec) : (oldVideo?.durationSec ?? 0),
      kind: info.kind,
      firstSeenAt: oldVideo?.firstSeenAt ?? at,
      updatedAt: at,
    };
    if (info.thumbnailUrl) video.thumbnailUrl = info.thumbnailUrl;

    await Promise.all([this.store.put("channels", channel), this.store.put("videos", video)]);
  }
}
