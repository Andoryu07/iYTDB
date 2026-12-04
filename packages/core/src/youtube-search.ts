import { parseTimestamp } from "./time";
import type { VideoCandidate } from "./metadata";

/**
 * Finds the video a title and channel name refer to in a YouTube search
 * results page. Used where only those are known, e.g. for videos played in the
 * YouTube Android app, which reports title and channel but no video id.
 */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null;

function initialData(html: string): unknown {
  const start = html.search(/(?:var\s+ytInitialData|window\["ytInitialData"\])\s*=\s*\{/);
  if (start < 0) return null;
  const open = html.indexOf("{", start);
  // Find the matching closing brace, skipping over strings.
  let depth = 0;
  let inString = false;
  for (let i = open; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(open, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const text = (v: unknown): string => {
  if (!isObj(v)) return "";
  if (typeof v.simpleText === "string") return v.simpleText;
  if (Array.isArray(v.runs)) return v.runs.map((r) => (isObj(r) && typeof r.text === "string" ? r.text : "")).join("");
  return "";
};

/** Every video result (videoRenderer) in a search results page, in order. */
export function searchResults(html: string): VideoCandidate[] {
  const out: VideoCandidate[] = [];
  const stack: unknown[] = [initialData(html)];
  while (stack.length && out.length < 40) {
    const node = stack.pop();
    if (!isObj(node)) continue;
    const r = node.videoRenderer;
    if (isObj(r) && typeof r.videoId === "string") {
      const owner = isObj(r.ownerText) && Array.isArray(r.ownerText.runs) ? (r.ownerText.runs[0] as Json | undefined) : undefined;
      const browse = isObj(owner?.navigationEndpoint) ? ((owner!.navigationEndpoint as Json).browseEndpoint as Json | undefined) : undefined;
      const c: VideoCandidate = { videoId: r.videoId, title: text(r.title), durationSec: parseTimestamp(text(r.lengthText)) ?? 0 };
      if (owner && typeof owner.text === "string") c.channelName = owner.text;
      if (typeof browse?.browseId === "string") c.channelId = browse.browseId;
      const handle = typeof browse?.canonicalBaseUrl === "string" ? browse.canonicalBaseUrl.match(/^\/(@[^/?#]+)/)?.[1] : undefined;
      if (handle) c.channelHandle = decodeURIComponent(handle);
      out.push(c);
      continue;
    }
    const children = Object.values(node);
    for (let i = children.length - 1; i >= 0; i--) if (isObj(children[i])) stack.push(children[i]);
  }
  return out;
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Picks the result matching the title and channel (and length, when known). */
export function pickSearchResult(results: VideoCandidate[], title: string, channel: string, durationSec = 0): VideoCandidate | null {
  const t = norm(title);
  const ch = norm(channel);
  const score = (c: VideoCandidate) =>
    (norm(c.title) === t ? 4 : norm(c.title).includes(t) || t.includes(norm(c.title)) ? 2 : 0) +
    (ch && norm(c.channelName ?? "") === ch ? 3 : 0) +
    (durationSec > 0 && c.durationSec > 0 && Math.abs(c.durationSec - durationSec) <= 2 ? 2 : 0);
  const best = [...results].sort((a, b) => score(b) - score(a))[0];
  // Need at least a title match, or a matching channel and length.
  return best && score(best) >= 4 ? best : null;
}

export function searchUrl(title: string, channel: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${channel}`.trim())}`;
}
