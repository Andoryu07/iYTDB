import { thumbnailUrl, type ParsedVideoUrl, type VideoInfo } from "@iytdb/core";
import type { RawPlayerInfo } from "./protocol";

/** Metadata scraped from the page as a fallback when the player API is unavailable. */
export interface DomInfo {
  title?: string;
  channelName?: string;
  channelHref?: string;
  avatarUrl?: string;
}

/** "/channel/UC123" -> { channelId }, "/@name" -> { handle } */
export function parseChannelHref(href: string | undefined): { channelId?: string; handle?: string } {
  if (!href) return {};
  let path = href;
  try {
    path = new URL(href, "https://www.youtube.com").pathname;
  } catch {
    // keep as-is
  }
  const channel = /^\/channel\/(UC[\w-]{10,})/.exec(path);
  if (channel) return { channelId: channel[1]! };
  const handle = /^\/(@[^/?#]+)/.exec(path);
  if (handle) return { handle: decodeURIComponent(handle[1]!) };
  return {};
}

const text = (el: Element | null | undefined) => el?.textContent?.trim() || undefined;

const CHANNEL_LINKS = [
  // Desktop watch page
  "ytd-watch-metadata ytd-video-owner-renderer ytd-channel-name a",
  "#owner ytd-channel-name a",
  "ytd-video-owner-renderer a.yt-simple-endpoint[href]",
  // Desktop Shorts
  "ytd-reel-video-renderer[is-active] ytd-channel-name a",
  "ytd-reel-video-renderer[is-active] a[href^='/@']",
  // Mobile site
  "ytm-slim-owner-renderer a[href]",
  "ytm-reel-player-overlay-renderer a[href^='/@']",
];

const TITLES = [
  "ytd-watch-metadata h1",
  "h1.ytd-watch-metadata",
  "ytd-reel-video-renderer[is-active] h2",
  ".slim-video-information-title",
  "ytm-slim-video-metadata-section-renderer h2",
];

const AVATARS = [
  "ytd-video-owner-renderer #avatar img",
  "ytd-reel-video-renderer[is-active] #avatar img",
  "ytm-slim-owner-renderer img",
];

export function readDomInfo(doc: Document): DomInfo {
  const info: DomInfo = {};
  for (const sel of CHANNEL_LINKS) {
    const a = doc.querySelector<HTMLAnchorElement>(sel);
    const href = a?.getAttribute("href");
    if (a && href) {
      info.channelHref = href;
      const name = text(a) ?? text(doc.querySelector(".slim-owner-channel-name"));
      if (name) info.channelName = name;
      break;
    }
  }
  for (const sel of TITLES) {
    const t = text(doc.querySelector(sel));
    if (t) {
      info.title = t;
      break;
    }
  }
  for (const sel of AVATARS) {
    const src = doc.querySelector<HTMLImageElement>(sel)?.getAttribute("src");
    if (src && src.startsWith("http")) {
      info.avatarUrl = src;
      break;
    }
  }
  return info;
}

const normalise = (s: string) => s.normalize("NFKC").trim().toLowerCase();
const sameName = (a: string, b: string) => normalise(a) === normalise(b);

/** YouTube avatar URLs carry a size ("=s48-c-k…"); ask for a sharper one. */
export function upscaleAvatar(url: string): string {
  return url.replace(/=s\d+(-)/, "=s176$1").replace(/=s\d+$/, "=s176");
}

/** Combines player data, page data and the URL into the info the recorder needs. */
export function buildVideoInfo(
  url: ParsedVideoUrl,
  raw: RawPlayerInfo | null,
  dom: DomInfo,
  mediaDurationSec?: number,
  documentTitle?: string,
): VideoInfo {
  // Right after in-page navigation the page can still show the previous video's
  // channel. Only use it when it agrees with the player (or the player says nothing).
  const domTrusted = !raw?.author || !dom.channelName || sameName(raw.author, dom.channelName);
  const fromHref = domTrusted ? parseChannelHref(dom.channelHref) : {};
  const channelId = raw?.channelId ?? fromHref.channelId ?? fromHref.handle ?? "unknown";
  const duration = raw?.lengthSeconds ?? (mediaDurationSec && Number.isFinite(mediaDurationSec) ? mediaDurationSec : 0);
  const title =
    raw?.title ?? dom.title ?? documentTitle?.replace(/^\(\d+\)\s*/, "").replace(/\s*-\s*YouTube$/, "") ?? url.videoId;

  const info: VideoInfo = {
    videoId: url.videoId,
    title,
    durationSec: Math.round(duration),
    kind: raw?.isLive ? "live" : url.kind,
    channelId,
    channelName: raw?.author ?? (domTrusted ? dom.channelName : undefined) ?? (channelId === "unknown" ? "Unknown channel" : channelId),
    thumbnailUrl: raw?.thumbnailUrl ?? thumbnailUrl(url.videoId),
  };
  if (fromHref.handle) info.channelHandle = fromHref.handle;
  const avatar = raw?.channelAvatarUrl ?? (domTrusted ? dom.avatarUrl : undefined);
  if (avatar) info.channelAvatarUrl = upscaleAvatar(avatar);
  if (raw?.category) info.category = raw.category;
  return info;
}

/** True when the info is good enough to start recording. */
export function isComplete(info: VideoInfo): boolean {
  return info.channelId !== "unknown" && (info.durationSec > 0 || info.kind === "live");
}
