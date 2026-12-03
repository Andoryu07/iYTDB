import { createDiaryEntry, shouldAutoLog } from "./diary";
import { makeProgress, resumeDecision, type ResumeDecision } from "./progress";
import type { Store } from "./storage/store";
import { toDayKey } from "./time";
import { MetadataWriter, type VideoInfo } from "./metadata";
import type { DiaryEntry, Progress, WatchSession } from "./types";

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
  private readonly metadata: MetadataWriter;

  constructor(
    private readonly store: Store,
    private readonly now: () => number = Date.now,
  ) {
    this.metadata = new MetadataWriter(store);
  }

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
    if (session && session.watchedSec > 0) {
      const channelId = await this.metadata.resolveChannelId({ channelId: session.channelId });
      await this.store.put("sessions", channelId === session.channelId ? session : { ...session, channelId });
    }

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

  /** Stores channel and video metadata (e.g. when an avatar shows up later). */
  async saveMetadata(info: VideoInfo): Promise<void> {
    await this.metadata.save(info, this.now());
  }
}
