/**
 * Reads the videos of a YouTube playlist page (e.g. Liked videos). Runs in the
 * page world so it can use YouTube's own render data, with a DOM fallback.
 */
import { parseTimestamp, parseVideoUrl, type VideoCandidate } from "@iytdb/core";

type Runs = { runs?: { text?: string; navigationEndpoint?: Endpoint }[]; simpleText?: string };
type Endpoint = { browseEndpoint?: { browseId?: string; canonicalBaseUrl?: string } };
type Thumbs = { thumbnails?: { url: string; width?: number }[] };

const ITEM_SELECTOR = "ytd-playlist-video-renderer, ytm-playlist-video-renderer";
const MAX_ITEMS = 5000;

function elementData(el: Element): Record<string, unknown> | undefined {
  const e = el as Element & { data?: unknown; __data?: { data?: unknown }; polymerController?: { data?: unknown } };
  const data = e.data ?? e.__data?.data ?? e.polymerController?.data;
  return data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
}

const text = (r: Runs | undefined) => r?.simpleText ?? r?.runs?.map((x) => x.text ?? "").join("") ?? "";

function fromData(data: Record<string, unknown>): VideoCandidate | null {
  const videoId = data.videoId;
  if (typeof videoId !== "string") return null;
  const byline = (data.shortBylineText as Runs | undefined)?.runs?.[0];
  // Deleted and private videos have no channel and no length.
  if (!byline) return null;
  const candidate: VideoCandidate = {
    videoId,
    title: text(data.title as Runs | undefined) || videoId,
    durationSec: Number(data.lengthSeconds) || 0,
  };
  if (byline.text) candidate.channelName = byline.text;
  const browse = byline.navigationEndpoint?.browseEndpoint;
  if (browse?.browseId?.startsWith("UC")) candidate.channelId = browse.browseId;
  const handle = browse?.canonicalBaseUrl?.match(/^\/(@[^/?#]+)/)?.[1];
  if (handle) candidate.channelHandle = decodeURIComponent(handle);
  const thumbs = (data.thumbnail as Thumbs | undefined)?.thumbnails ?? [];
  const thumb = thumbs.find((t) => (t.width ?? 0) >= 320) ?? thumbs[thumbs.length - 1];
  if (thumb?.url) candidate.thumbnailUrl = thumb.url.split("?")[0]!;
  return candidate;
}

function fromDom(el: Element): VideoCandidate | null {
  const link = el.querySelector<HTMLAnchorElement>("a#video-title, a[href*='watch?v=']");
  const parsed = link ? parseVideoUrl(new URL(link.getAttribute("href") ?? "", location.origin).href) : null;
  if (!parsed) return null;
  const channel = el.querySelector<HTMLAnchorElement>("ytd-channel-name a, #byline-container a, a[href^='/@'], a[href^='/channel/']");
  if (!channel) return null;
  const candidate: VideoCandidate = {
    videoId: parsed.videoId,
    title: (link?.getAttribute("title") || link?.textContent || parsed.videoId).trim(),
    durationSec: parseTimestamp(el.querySelector("ytd-thumbnail-overlay-time-status-renderer, .badge-shape-wiz__text, .yt-badge-shape__text")?.textContent?.trim() ?? "") ?? 0,
  };
  const name = channel.textContent?.trim();
  if (name) candidate.channelName = name;
  const href = channel.getAttribute("href") ?? "";
  const id = href.match(/^\/channel\/(UC[\w-]+)/)?.[1];
  if (id) candidate.channelId = id;
  const handle = href.match(/^\/(@[^/?#]+)/)?.[1];
  if (handle) candidate.channelHandle = decodeURIComponent(handle);
  return candidate;
}

export function readPlaylistItem(el: Element): VideoCandidate | null {
  const data = elementData(el);
  return (data && fromData(data)) ?? fromDom(el);
}

export function playlistTitle(): string {
  const el = document.querySelector("ytd-playlist-header-renderer h1, yt-page-header-view-model h1, h1#title, .playlist-header h1");
  return el?.textContent?.trim() || document.title.replace(/\s*-\s*YouTube$/, "").trim() || "Playlist";
}

/** Collects every video, scrolling to make YouTube load the rest of the list. */
export async function collectPlaylist(onProgress: (count: number) => void): Promise<VideoCandidate[]> {
  const seen = new Map<string, VideoCandidate>();
  const read = () => {
    for (const el of document.querySelectorAll(ITEM_SELECTOR)) {
      const item = readPlaylistItem(el);
      if (item && !seen.has(item.videoId)) seen.set(item.videoId, item);
    }
  };
  const startY = window.scrollY;
  read();
  onProgress(seen.size);
  let stalls = 0;
  while (seen.size < MAX_ITEMS) {
    const more = document.querySelector("ytd-continuation-item-renderer, ytm-continuation-item-renderer");
    if (!more) break;
    const before = seen.size;
    more.scrollIntoView();
    window.scrollTo(0, document.documentElement.scrollHeight);
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 300));
      read();
      if (seen.size > before) break;
    }
    onProgress(seen.size);
    if (seen.size === before && ++stalls >= 2) break;
    if (seen.size > before) stalls = 0;
  }
  window.scrollTo(0, startY);
  return [...seen.values()];
}
