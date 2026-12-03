/**
 * Reads the videos of a YouTube playlist page (e.g. Liked videos). Runs in the
 * page world so it can use YouTube's own render data. YouTube's markup changes
 * often, so it understands several item types, searches their data generically
 * and falls back to reading links from the page.
 */
import { parseTimestamp, parseVideoUrl, type VideoCandidate } from "@iytdb/core";

/** List items YouTube has used for playlist entries (desktop and mobile). */
export const ITEM_SELECTORS = [
  "ytd-playlist-video-renderer",
  "ytm-playlist-video-renderer",
  "yt-lockup-view-model",
  "ytd-rich-item-renderer",
  "ytd-video-renderer",
  "ytm-video-with-context-renderer",
  "ytm-compact-video-renderer",
];
const CONTINUATION = "ytd-continuation-item-renderer, ytm-continuation-item-renderer, yt-next-continuation, .continuation";
const CHANNEL_LINK = "a[href^='/@'], a[href^='/channel/'], a[href*='youtube.com/@'], a[href*='youtube.com/channel/']";
const MAX_ITEMS = 5000;
const DURATION = /^(\d{1,2}:)?\d{1,2}:\d{2}$/;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null;

function elementData(el: Element): Json | undefined {
  const e = el as Element & { data?: unknown; __data?: { data?: unknown }; polymerController?: { data?: unknown } };
  const data = e.data ?? e.__data?.data ?? e.polymerController?.data;
  return isObj(data) ? data : undefined;
}

/** Depth-first search through render data for the first value accepted by `pick`. */
function find<T>(root: unknown, pick: (value: Json) => T | undefined, maxNodes = 4000): T | undefined {
  const stack: unknown[] = [root];
  const seen = new Set<unknown>();
  let visited = 0;
  while (stack.length && visited++ < maxNodes) {
    const node = stack.pop();
    if (!isObj(node) || seen.has(node)) continue;
    seen.add(node);
    const hit = pick(node);
    if (hit !== undefined) return hit;
    const children = Array.isArray(node) ? node : Object.values(node);
    for (let i = children.length - 1; i >= 0; i--) if (isObj(children[i])) stack.push(children[i]);
  }
  return undefined;
}

function textOf(v: unknown): string | undefined {
  if (typeof v === "string") return v;
  if (!isObj(v)) return undefined;
  if (typeof v.simpleText === "string") return v.simpleText;
  if (typeof v.content === "string") return v.content;
  if (Array.isArray(v.runs)) return v.runs.map((r) => (isObj(r) && typeof r.text === "string" ? r.text : "")).join("");
  return undefined;
}

/** Reads a candidate from an item's render data (old renderers and newer view models). */
export function fromData(data: Json): VideoCandidate | null {
  const videoId =
    (typeof data.videoId === "string" && data.videoId) ||
    (typeof data.contentId === "string" && data.contentId) ||
    find(data, (n) => (typeof n.videoId === "string" ? n.videoId : undefined));
  if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null;

  const channel = find(data, (n) => {
    const browse = isObj(n.browseEndpoint) ? n.browseEndpoint : undefined;
    return typeof browse?.browseId === "string" && browse.browseId.startsWith("UC") ? browse : undefined;
  });
  const byline = textOf(data.shortBylineText) ?? textOf(data.longBylineText);
  // Deleted and private videos have no channel.
  if (!channel && !byline) return null;

  const title =
    textOf(data.title) ??
    find(data, (n) => (isObj(n.lockupMetadataViewModel) ? textOf((n.lockupMetadataViewModel as Json).title) : undefined)) ??
    videoId;
  const lengthSeconds = Number(data.lengthSeconds);
  const durationText = Number.isFinite(lengthSeconds) && lengthSeconds > 0
    ? undefined
    : find(data, (n) => {
        for (const key of ["text", "content", "simpleText"]) {
          const v = n[key];
          if (typeof v === "string" && DURATION.test(v.trim())) return v.trim();
        }
        return undefined;
      });

  const candidate: VideoCandidate = {
    videoId,
    title,
    durationSec: lengthSeconds > 0 ? lengthSeconds : (durationText ? (parseTimestamp(durationText) ?? 0) : 0),
  };
  if (channel?.browseId) candidate.channelId = channel.browseId as string;
  const handle = typeof channel?.canonicalBaseUrl === "string" ? channel.canonicalBaseUrl.match(/^\/(@[^/?#]+)/)?.[1] : undefined;
  if (handle) candidate.channelHandle = decodeURIComponent(handle);
  const name =
    byline ??
    find(data, (n) => {
      const rows = isObj(n.contentMetadataViewModel) ? (n.contentMetadataViewModel as Json).metadataRows : undefined;
      const first = Array.isArray(rows) && isObj(rows[0]) && Array.isArray(rows[0].metadataParts) ? rows[0].metadataParts[0] : undefined;
      return isObj(first) ? textOf(first.text) : undefined;
    });
  if (name) candidate.channelName = name;
  const thumbs = find(data, (n) => (Array.isArray(n.thumbnails) || Array.isArray(n.sources) ? ((n.thumbnails ?? n.sources) as { url?: string; width?: number }[]) : undefined));
  const thumb = thumbs?.find((t) => (t.width ?? 0) >= 320) ?? thumbs?.[thumbs.length - 1];
  // Only video thumbnails (i.ytimg.com/vi/…), never the channel's avatar.
  if (thumb?.url?.includes("/vi/")) candidate.thumbnailUrl = thumb.url.split("?")[0]!;
  return candidate;
}

/** Reads a candidate from an element's markup. */
export function fromDom(el: Element): VideoCandidate | null {
  const link = el.querySelector<HTMLAnchorElement>("a#video-title, a[href*='watch?v='], a[href*='/shorts/']");
  const parsed = link ? parseVideoUrl(new URL(link.getAttribute("href") ?? "", "https://www.youtube.com").href) : null;
  if (!parsed) return null;
  const channel = el.querySelector<HTMLAnchorElement>(CHANNEL_LINK);
  if (!channel) return null;
  const titleEl = el.querySelector("#video-title, h3, [title]");
  const title = (link?.getAttribute("title") || titleEl?.getAttribute("title") || titleEl?.textContent || link?.textContent || parsed.videoId).trim();
  let durationSec = 0;
  for (const node of el.querySelectorAll("[class*='badge'], [class*='time-status'], [class*='TimeStatus'], span, div")) {
    const t = node.childElementCount === 0 ? node.textContent?.trim() ?? "" : "";
    if (DURATION.test(t)) {
      durationSec = parseTimestamp(t) ?? 0;
      break;
    }
  }
  const candidate: VideoCandidate = { videoId: parsed.videoId, title, durationSec };
  const name = channel.textContent?.trim();
  if (name) candidate.channelName = name;
  const path = new URL(channel.getAttribute("href") ?? "", "https://www.youtube.com").pathname;
  const id = path.match(/^\/channel\/(UC[\w-]+)/)?.[1];
  if (id) candidate.channelId = id;
  const handle = path.match(/^\/(@[^/?#]+)/)?.[1];
  if (handle) candidate.channelHandle = decodeURIComponent(handle);
  return candidate;
}

export function readPlaylistItem(el: Element): VideoCandidate | null {
  const data = elementData(el);
  return (data && fromData(data)) ?? fromDom(el);
}

/** The main list area, so recommendations or the header's "Play all" don't sneak in. */
function listRoot(): ParentNode {
  return (
    document.querySelector("ytd-browse:not([hidden]) ytd-playlist-video-list-renderer") ??
    document.querySelector("ytd-browse:not([hidden]) #primary") ??
    document.querySelector("ytm-playlist ytm-section-list-renderer, ytm-browse") ??
    document
  );
}

/** Item elements, or (if YouTube changed its markup) containers around video links. */
function itemElements(root: ParentNode): Element[] {
  const items = [...root.querySelectorAll(ITEM_SELECTORS.join(","))].filter(
    // Nested renderers (e.g. a lockup inside a rich item) would be read twice.
    (el, _, all) => !all.some((other) => other !== el && other.contains(el)),
  );
  if (items.length) return items;
  const containers = new Set<Element>();
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[href*='watch?v=']")) {
    let el: Element | null = a;
    for (let depth = 0; el && depth < 8; depth++, el = el.parentElement) {
      if (el.querySelector(CHANNEL_LINK)) {
        containers.add(el);
        break;
      }
    }
  }
  return [...containers];
}

export interface PlaylistDiagnostics {
  url: string;
  itemCounts: Record<string, number>;
  videoLinks: number;
}

export function diagnostics(): PlaylistDiagnostics {
  return {
    url: location.href,
    itemCounts: Object.fromEntries(ITEM_SELECTORS.map((s) => [s, document.querySelectorAll(s).length])),
    videoLinks: document.querySelectorAll("a[href*='watch?v=']").length,
  };
}

export function playlistTitle(): string {
  const el = document.querySelector(
    "ytd-browse:not([hidden]) yt-page-header-view-model h1, ytd-playlist-header-renderer h1, yt-dynamic-text-view-model h1, h1#title, .playlist-header h1",
  );
  return el?.textContent?.trim() || document.title.replace(/\s*-\s*YouTube$/, "").trim() || "Playlist";
}

/** Collects every video, scrolling to make YouTube load the rest of the list. */
export async function collectPlaylist(onProgress: (count: number) => void): Promise<VideoCandidate[]> {
  const seen = new Map<string, VideoCandidate>();
  const read = () => {
    for (const el of itemElements(listRoot())) {
      const item = readPlaylistItem(el);
      if (item && !seen.has(item.videoId)) seen.set(item.videoId, item);
    }
  };
  const startY = window.scrollY;
  read();
  onProgress(seen.size);
  let stalls = 0;
  while (seen.size < MAX_ITEMS && stalls < 2) {
    const before = seen.size;
    const height = document.documentElement.scrollHeight;
    document.querySelector(CONTINUATION)?.scrollIntoView();
    window.scrollTo(0, document.documentElement.scrollHeight);
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 300));
      read();
      if (seen.size > before) break;
    }
    onProgress(seen.size);
    const grew = seen.size > before || document.documentElement.scrollHeight > height;
    stalls = grew ? 0 : stalls + 1;
    // Nothing more to load: no loader element and nothing new appeared.
    if (!document.querySelector(CONTINUATION) && seen.size === before) break;
  }
  window.scrollTo(0, startY);
  return [...seen.values()];
}
