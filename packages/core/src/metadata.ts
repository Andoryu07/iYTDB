import type { Store } from "./storage/store";
import type { Channel, Video, VideoKind } from "./types";

/** What is known about a video and its channel, from the player page or a playlist. */
export interface VideoInfo {
  videoId: string;
  title: string;
  durationSec: number;
  kind: VideoKind;
  /** YouTube channel id (UC…) when known, otherwise the channel's @handle. */
  channelId: string;
  channelName: string;
  channelHandle?: string;
  channelAvatarUrl?: string;
  thumbnailUrl?: string;
  /** YouTube's category for the video. */
  category?: string;
}

const isHandle = (id: string) => id.startsWith("@");

/**
 * Re-points everything stored under one channel id (typically a creator's
 * @handle, for creators first seen without an id) to another, and removes it.
 * Returns the removed channel, if there was one.
 */
export async function mergeChannelInto(store: Store, handle: string, channelId: string): Promise<Channel | undefined> {
  if (handle === channelId) return undefined;
  const alias = await store.get("channels", handle);
  if (!alias) return undefined;
  const [videos, sessions] = await Promise.all([store.getAll("videos"), store.getAll("sessions")]);
  await Promise.all([
    store.putMany(
      "videos",
      videos.filter((v) => v.channelId === handle).map((v) => ({ ...v, channelId })),
    ),
    store.putMany(
      "sessions",
      sessions.filter((s) => s.channelId === handle).map((s) => ({ ...s, channelId })),
    ),
  ]);
  await store.delete("channels", handle);
  return alias;
}

/**
 * Saves channel and video metadata, keeping first-seen times and filling
 * gaps from what was stored before. Handles the same creator being known by
 * @handle and by channel id.
 */
export class MetadataWriter {
  private handles: Map<string, string> | null = null;

  constructor(private readonly store: Store) {}

  /** Maps an @handle to the creator's channel id when we already know it. */
  async resolveChannelId(info: Pick<VideoInfo, "channelId" | "channelHandle">): Promise<string> {
    if (!isHandle(info.channelId)) return info.channelId;
    if (!this.handles) {
      const channels = await this.store.getAll("channels");
      this.handles = new Map(channels.filter((c) => c.handle && !isHandle(c.id)).map((c) => [c.handle!.toLowerCase(), c.id]));
    }
    return this.handles.get(info.channelId.toLowerCase()) ?? info.channelId;
  }

  async save(info: VideoInfo, at: number): Promise<{ channel: Channel; video: Video }> {
    const channelId = await this.resolveChannelId(info);
    const handle = info.channelHandle ?? (isHandle(info.channelId) ? info.channelId : undefined);

    let alias: Channel | undefined;
    if (handle && !isHandle(channelId)) {
      alias = await mergeChannelInto(this.store, handle, channelId);
      this.handles?.set(handle.toLowerCase(), channelId);
    }

    const [storedChannel, oldVideo] = await Promise.all([this.store.get("channels", channelId), this.store.get("videos", info.videoId)]);
    const oldChannel = storedChannel ?? alias;

    const channel: Channel = {
      ...alias,
      ...storedChannel,
      id: channelId,
      name: info.channelName || oldChannel?.name || channelId,
      firstSeenAt: Math.min(storedChannel?.firstSeenAt ?? at, alias?.firstSeenAt ?? at),
      updatedAt: at,
    };
    if (handle) channel.handle = handle;
    if (info.channelAvatarUrl) channel.avatarUrl = info.channelAvatarUrl;

    const video: Video = {
      ...oldVideo,
      id: info.videoId,
      title: info.title || oldVideo?.title || info.videoId,
      channelId,
      durationSec: info.durationSec > 0 ? Math.round(info.durationSec) : (oldVideo?.durationSec ?? 0),
      kind: info.kind,
      firstSeenAt: oldVideo?.firstSeenAt ?? at,
      updatedAt: at,
    };
    if (info.thumbnailUrl) video.thumbnailUrl = info.thumbnailUrl;
    if (info.category) video.category = info.category;

    await Promise.all([this.store.put("channels", channel), this.store.put("videos", video)]);
    return { channel, video };
  }
}

/** A video found outside of playback (e.g. on a playlist page), not yet in the diary. */
export interface VideoCandidate {
  videoId: string;
  title: string;
  durationSec: number;
  /** Channel id (UC…) when known. */
  channelId?: string;
  channelName?: string;
  channelHandle?: string;
  thumbnailUrl?: string;
}

/** Turns a candidate into the metadata the store needs, falling back to the @handle as id. */
export function candidateToInfo(c: VideoCandidate): VideoInfo {
  const channelId = c.channelId ?? c.channelHandle ?? "unknown";
  return {
    videoId: c.videoId,
    title: c.title,
    durationSec: c.durationSec,
    kind: "video",
    channelId,
    channelName: c.channelName ?? (channelId === "unknown" ? "Unknown channel" : channelId),
    ...(c.channelHandle ? { channelHandle: c.channelHandle } : {}),
    ...(c.thumbnailUrl ? { thumbnailUrl: c.thumbnailUrl } : {}),
  };
}
