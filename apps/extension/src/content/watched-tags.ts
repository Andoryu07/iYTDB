/**
 * Marks videos that are in your diary with a green "✓ Watched" tag on YouTube's
 * video tiles (channel pages, home, search, recommendations, playlists), on the
 * same line as the views and date, and can hide them to show only unwatched ones.
 */
import { parseVideoUrl } from "@iytdb/core";
import { sendToBackground } from "../messages";

/** Tiles YouTube uses for videos; the outer ones are what gets hidden. */
const TILES = [
  "ytd-rich-item-renderer",
  "ytd-grid-video-renderer",
  "ytd-video-renderer",
  "ytd-compact-video-renderer",
  "ytd-playlist-video-renderer",
  "ytd-playlist-panel-video-renderer",
  "ytd-reel-item-renderer",
  "ytm-rich-item-renderer",
  "ytm-video-with-context-renderer",
  "ytm-compact-video-renderer",
  "ytm-playlist-video-renderer",
  "yt-lockup-view-model",
].join(",");

/** The line with the views and upload date, newest layouts first. */
const META_LINES = [
  ".yt-content-metadata-view-model__metadata-row:last-child",
  ".yt-content-metadata-view-model-wiz__metadata-row:last-child",
  "yt-content-metadata-view-model [class*='metadata-row']:last-child",
  "#metadata-line",
  "ytd-video-meta-block #metadata",
  ".YtmBadgeAndBylineRendererItemByline",
];
const FALLBACKS = ["#details #meta", "#meta", ".yt-lockup-metadata-view-model", "#details", ".details"];

const TAG = "iytdb-watched";
const WATCHED_ATTR = "data-iytdb-watched-item";
const FILTER_ATTR = "data-iytdb-unwatched-only";

const STYLE = `
:host { display: inline-block; vertical-align: baseline; margin-left: 8px; }
span {
  display: inline-flex; align-items: baseline; gap: 3px; padding: 1px 6px;
  font: 700 12px/1.5 "Roboto", system-ui, sans-serif; letter-spacing: 0.02em; text-transform: uppercase;
  color: var(--green); background: var(--green-bg);
}
`;

function isDark(): boolean {
  return document.documentElement.hasAttribute("dark") || matchMedia("(prefers-color-scheme: dark)").matches;
}

function videoIdOf(tile: Element): string | null {
  const link = tile.querySelector<HTMLAnchorElement>("a[href*='watch?v='], a[href*='/shorts/']");
  const href = link?.getAttribute("href");
  if (!href) return null;
  return parseVideoUrl(new URL(href, "https://www.youtube.com").href)?.videoId ?? null;
}

function makeTag(videoId: string): HTMLElement {
  const host = document.createElement(TAG);
  host.setAttribute("data-video", videoId);
  host.setAttribute("title", "In your iYTDB diary");
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const label = document.createElement("span");
  label.textContent = "✓ Watched";
  shadow.append(style, label);
  return host;
}

let watched = new Set<string>();
let observer: MutationObserver | null = null;
let scanTimer: ReturnType<typeof setTimeout> | null = null;

function ensurePageStyle(): void {
  if (document.getElementById("iytdb-watched-style")) return;
  const style = document.createElement("style");
  style.id = "iytdb-watched-style";
  style.textContent = `[${FILTER_ATTR}] [${WATCHED_ATTR}] { display: none !important; }`;
  document.head.append(style);
}

/** Adds, updates or removes tags on every tile currently on the page. */
export function scan(root: ParentNode = document): void {
  const dark = isDark();
  // Tiles nest (a lockup inside a rich item): only handle the outermost.
  const tiles = [...root.querySelectorAll(TILES)].filter((el) => !el.parentElement?.closest(TILES));
  for (const tile of tiles) {
    const id = videoIdOf(tile);
    const existing = tile.querySelector<HTMLElement>(TAG);
    const isWatched = !!id && watched.has(id);
    if (!isWatched) {
      existing?.remove();
      tile.removeAttribute(WATCHED_ATTR);
      continue;
    }
    tile.setAttribute(WATCHED_ATTR, "");
    if (existing?.getAttribute("data-video") === id && existing.isConnected) continue;
    existing?.remove();
    const line = META_LINES.map((s) => tile.querySelector(s)).find(Boolean) ?? FALLBACKS.map((s) => tile.querySelector(s)).find(Boolean);
    if (!line) continue;
    const tag = makeTag(id);
    tag.style.cssText = dark ? "--green:#2fe07a;--green-bg:rgba(0,212,90,.16)" : "--green:#0a7d38;--green-bg:rgba(0,170,70,.12)";
    line.append(tag);
  }
}

function scheduleScan(): void {
  if (scanTimer) return;
  scanTimer = setTimeout(() => {
    scanTimer = null;
    scan();
  }, 300);
}

/** Reloads which videos are in the diary. */
export async function refreshWatched(): Promise<void> {
  try {
    const { videoIds } = await sendToBackground({ type: "watched:list" });
    watched = new Set(videoIds);
    scan();
  } catch {
    // Extension reloaded or unavailable; keep what we have.
  }
}

/** Hides videos you've watched (true) or shows everything again. */
export function setUnwatchedOnly(on: boolean): void {
  ensurePageStyle();
  document.documentElement.toggleAttribute(FILTER_ATTR, on);
}

export function isUnwatchedOnly(): boolean {
  return document.documentElement.hasAttribute(FILTER_ATTR);
}

export function watchedCount(): number {
  return watched.size;
}

/** Starts tagging tiles as YouTube renders them. */
export function startWatchedTags(): void {
  if (observer) return;
  ensurePageStyle();
  observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  void refreshWatched();
  setInterval(() => document.visibilityState === "visible" && void refreshWatched(), 30_000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void refreshWatched());
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.diaryChangedAt) void refreshWatched();
  });
}
