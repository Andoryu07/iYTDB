/** Reads the channel shown on a YouTube channel page (page world: uses YouTube's data). */

export interface ChannelPageInfo {
  channelId?: string;
  handle?: string;
  name?: string;
  /** Number of uploads from the header, e.g. "1.2K videos" → 1200. */
  videoCount?: number;
  /** True when the header abbreviated the count (1.2K), so it's approximate. */
  approximate?: boolean;
  /** The page still showed another channel's data; try again shortly. */
  stale?: boolean;
}

/** "/@name/videos" → { handle }, "/channel/UC…" → { channelId } */
export function channelFromUrl(href: string): { handle?: string; channelId?: string } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  const handle = url.pathname.match(/^\/(@[^/?#]+)/)?.[1];
  if (handle) return { handle: decodeURIComponent(handle) };
  const id = url.pathname.match(/^\/channel\/(UC[\w-]+)/)?.[1];
  if (id) return { channelId: id };
  if (/^\/(c|user)\/[^/]+/.test(url.pathname)) return {};
  return null;
}

/** Parses "234 videos", "1,234 videos", "1.2K videos", "2 tis. videí"-style counts (English and numeric forms). */
export function parseVideoCount(text: string): { count: number; approximate: boolean } | null {
  const m = text.match(/([\d][\d.,\s ]*)\s*([KMB])?\s+videos?\b/i);
  if (!m) return null;
  const suffix = m[2]?.toUpperCase();
  const raw = m[1]!.replace(/[\s ]/g, "");
  if (suffix) {
    const n = Number(raw.replace(",", "."));
    if (!Number.isFinite(n)) return null;
    return { count: Math.round(n * { K: 1e3, M: 1e6, B: 1e9 }[suffix as "K" | "M" | "B"]), approximate: true };
  }
  const n = Number(raw.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? { count: n, approximate: false } : null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null;

function deepFind<T>(root: unknown, pick: (n: Json) => T | undefined, maxNodes = 20000): T | undefined {
  const stack: unknown[] = [root];
  const seen = new Set<unknown>();
  let visited = 0;
  while (stack.length && visited++ < maxNodes) {
    const node = stack.pop();
    if (!isObj(node) || seen.has(node)) continue;
    seen.add(node);
    const hit = pick(node);
    if (hit !== undefined) return hit;
    for (const v of Object.values(node)) if (isObj(v)) stack.push(v);
  }
  return undefined;
}

const HEADER = "yt-page-header-view-model, #page-header, ytd-c4-tabbed-header-renderer, #channel-header, ytm-c4-tabbed-header-renderer, .c4-tabbed-header";

function fromUrlOnly(info: ChannelPageInfo): ChannelPageInfo {
  const out: ChannelPageInfo = {};
  if (info.handle) out.handle = info.handle;
  if (info.channelId) out.channelId = info.channelId;
  return out;
}

/** Whether the page's channel metadata is for the channel named in the URL. */
function matchesUrl(meta: Json, info: ChannelPageInfo): boolean {
  if (info.channelId) return meta.externalId === undefined || meta.externalId === info.channelId;
  if (!info.handle) return true;
  const handle = info.handle.toLowerCase();
  const urls = [meta.vanityChannelUrl, ...(Array.isArray(meta.ownerUrls) ? meta.ownerUrls : [])]
    .filter((u): u is string => typeof u === "string")
    .map((u) => decodeURIComponent(u).toLowerCase());
  return urls.length === 0 || urls.some((u) => u.endsWith(`/${handle}`));
}

/** The channel's metadata block in a browse response (it sits near the top, so look there first). */
function channelMetadata(data: unknown): Json | undefined {
  if (!isObj(data)) return undefined;
  for (const root of [data, data.response, data.data]) {
    if (isObj(root) && isObj(root.metadata) && isObj((root.metadata as Json).channelMetadataRenderer)) {
      return (root.metadata as Json).channelMetadataRenderer as Json;
    }
  }
  return deepFind(data, (n) => (isObj(n.channelMetadataRenderer) ? (n.channelMetadataRenderer as Json) : undefined));
}

export function readChannelPage(doc: Document = document): ChannelPageInfo {
  const info: ChannelPageInfo = {};
  const fromUrl = channelFromUrl(location.href);
  if (fromUrl?.handle) info.handle = fromUrl.handle;
  if (fromUrl?.channelId) info.channelId = fromUrl.channelId;

  const browse = doc.querySelector("ytd-browse:not([hidden])") as (Element & { data?: unknown }) | null;
  let data: unknown = browse?.data;
  let meta = channelMetadata(data);
  // On a full page load the data may only be in ytInitialData; use it if it is this channel.
  const initial = (globalThis as { ytInitialData?: unknown }).ytInitialData;
  if (!meta && isObj(initial)) {
    const initialMeta = channelMetadata(initial);
    const vanity = typeof initialMeta?.vanityChannelUrl === "string" ? initialMeta.vanityChannelUrl.toLowerCase() : "";
    const sameChannel =
      (info.handle && vanity.endsWith(`/${info.handle.toLowerCase()}`)) || (info.channelId && initialMeta?.externalId === info.channelId);
    if (sameChannel) {
      data = initial;
      meta = initialMeta;
    }
  }
  // After in-page navigation the previous channel's data can linger for a moment:
  // only use page data once it belongs to the channel in the address bar.
  if (meta && !matchesUrl(meta, info)) return { ...fromUrlOnly(info), stale: true };
  if (typeof meta?.externalId === "string") info.channelId = meta.externalId;
  if (typeof meta?.title === "string") info.name = meta.title;
  if (isObj(data)) {
    const countText = deepFind(isObj(data.header) ? data.header : data, (n) => {
      for (const key of ["content", "simpleText", "text"]) {
        const v = n[key];
        if (typeof v === "string" && parseVideoCount(v)) return v;
      }
      return undefined;
    });
    const parsed = countText ? parseVideoCount(countText) : null;
    if (parsed) Object.assign(info, { videoCount: parsed.count, approximate: parsed.approximate });
  }

  if (info.videoCount === undefined) {
    const header = doc.querySelector(HEADER);
    const text = header?.textContent ?? "";
    // The header may also still show the previous channel.
    if (info.handle && !meta && !text.toLowerCase().includes(info.handle.toLowerCase())) return { ...fromUrlOnly(info), stale: true };
    const parsed = header?.textContent ? parseVideoCount(header.textContent.replace(/\s+/g, " ")) : null;
    if (parsed) Object.assign(info, { videoCount: parsed.count, approximate: parsed.approximate });
  }
  if (!info.name) {
    const h1 = doc.querySelector(`${HEADER.split(",").map((s) => `${s.trim()} h1`).join(",")}`);
    if (h1?.textContent?.trim()) info.name = h1.textContent.trim();
  }
  return info;
}
