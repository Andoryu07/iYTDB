import type { VideoKind } from "./types";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export interface ParsedVideoUrl {
  videoId: string;
  kind: VideoKind;
  /** Start time requested through ?t= / &start=, if any. */
  startSec?: number;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
]);

export function isValidVideoId(id: string | null | undefined): id is string {
  return !!id && VIDEO_ID.test(id);
}

/** Parses "1h2m3s", "90s", "90" style start times used by YouTube links. */
export function parseStartParam(value: string | null): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!m || (!m[1] && !m[2] && !m[3])) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/**
 * Extracts the video id from any of the usual YouTube URL shapes:
 * /watch?v=, /shorts/, /live/, /embed/ and youtu.be short links.
 */
export function parseVideoUrl(input: string): ParsedVideoUrl | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (!YOUTUBE_HOSTS.has(url.hostname)) return null;

  const startSec = parseStartParam(url.searchParams.get("t") ?? url.searchParams.get("start"));
  const segments = url.pathname.split("/").filter(Boolean);
  let videoId: string | null | undefined = null;
  let kind: VideoKind = "video";

  if (url.hostname === "youtu.be") {
    videoId = segments[0];
  } else if (segments[0] === "watch") {
    videoId = url.searchParams.get("v");
  } else if (segments[0] === "shorts") {
    videoId = segments[1];
    kind = "short";
  } else if (segments[0] === "live") {
    videoId = segments[1];
    kind = "live";
  } else if (segments[0] === "embed") {
    videoId = segments[1];
  }

  if (!isValidVideoId(videoId)) return null;
  return startSec === undefined ? { videoId, kind } : { videoId, kind, startSec };
}

export function videoUrl(videoId: string, startSec?: number): string {
  const t = startSec && startSec > 0 ? `&t=${Math.floor(startSec)}s` : "";
  return `https://www.youtube.com/watch?v=${videoId}${t}`;
}

export function thumbnailUrl(videoId: string, quality: "default" | "mqdefault" | "hqdefault" = "mqdefault"): string {
  return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
}

export function channelUrl(channelId: string): string {
  return channelId.startsWith("@")
    ? `https://www.youtube.com/${channelId}`
    : `https://www.youtube.com/channel/${channelId}`;
}
