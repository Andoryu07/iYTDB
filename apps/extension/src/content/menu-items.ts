/**
 * Adds "Log in iYTDB" and "Save to iYTDB list" to YouTube's ⋮ menu on video
 * tiles (home, search, channel pages, recommendations), so videos can be
 * logged without opening them.
 */
import { candidateToInfo, type VideoInfo } from "@iytdb/core";
import { sendToBackground } from "../messages";
import { createDialogHost, openLogDialog, openSaveDialog } from "./log-ui";
import { fromDom } from "./playlist-reader";
import { refreshWatched } from "./watched-tags";

const TILES = [
  "ytd-rich-item-renderer",
  "ytd-video-renderer",
  "ytd-compact-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-playlist-video-renderer",
  "ytd-playlist-panel-video-renderer",
  "yt-lockup-view-model",
  "ytm-video-with-context-renderer",
  "ytm-compact-video-renderer",
  "ytm-rich-item-renderer",
].join(",");

/** Where YouTube renders the menu's list of items (classic and newer menus, desktop and mobile). */
const MENU_LISTS = [
  "ytd-popup-container tp-yt-iron-dropdown ytd-menu-popup-renderer tp-yt-paper-listbox",
  "ytd-popup-container tp-yt-iron-dropdown ytd-menu-popup-renderer #items",
  "ytd-popup-container yt-sheet-view-model yt-list-view-model",
  "ytd-popup-container yt-list-view-model",
  "yt-contextual-sheet-layout yt-list-view-model",
  "ytm-menu-popup-renderer",
  "bottom-sheet-container ytm-menu-service-item-renderer",
];

const ITEM_STYLE = `
:host { display: block; }
button {
  all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 16px; width: 100%; min-height: 36px;
  padding: 0 36px 0 16px; cursor: pointer; font: 400 14px/20px "Roboto", system-ui, sans-serif; color: var(--text); white-space: nowrap;
}
button:hover, button:focus-visible { background: var(--hover); }
.icon { width: 24px; text-align: center; font-size: 17px; color: var(--accent); }
`;

interface Target {
  videoId: string;
  tile: Element;
  at: number;
}

let target: Target | null = null;

function visible(el: Element | null): el is Element {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function findMenuList(): Element | null {
  for (const sel of MENU_LISTS) {
    for (const el of document.querySelectorAll(sel)) {
      const list = sel.endsWith("ytm-menu-service-item-renderer") ? el.parentElement : el;
      if (visible(list)) return list;
    }
  }
  return null;
}

function dark(): boolean {
  return document.documentElement.hasAttribute("dark") || matchMedia("(prefers-color-scheme: dark)").matches;
}

function menuItem(icon: string, label: string, onClick: () => void): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute("data-iytdb", "menu-item");
  host.setAttribute("role", "menuitem");
  host.style.cssText = dark() ? "--text:#f1f1f1;--hover:rgba(255,255,255,.1);--accent:#a78bfa" : "--text:#0f0f0f;--hover:rgba(0,0,0,.05);--accent:#7c3aed";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = ITEM_STYLE;
  const button = document.createElement("button");
  button.type = "button";
  const i = document.createElement("span");
  i.className = "icon";
  i.textContent = icon;
  button.append(i, label);
  button.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  shadow.append(style, button);
  return host;
}

/** Closes YouTube's menu (it listens for Escape and outside clicks). */
function closeMenu(list: Element): void {
  for (const el of [list, document.activeElement ?? document.body, document]) {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, composed: true }));
  }
}

/** What we know about the tile's video, completed from YouTube's oEmbed when needed. */
async function infoFor(t: Target): Promise<VideoInfo> {
  const fromTile = fromDom(t.tile);
  const candidate = fromTile ?? { videoId: t.videoId, title: t.videoId, durationSec: 0 };
  if (!candidate.channelId && !candidate.channelHandle) {
    const looked = await sendToBackground({ type: "video:lookup", videoId: t.videoId }).catch(() => null);
    if (looked?.channelHandle) candidate.channelHandle = looked.channelHandle;
    if (looked?.channelName && !candidate.channelName) candidate.channelName = looked.channelName;
    if (looked?.title && candidate.title === t.videoId) candidate.title = looked.title;
  }
  return candidateToInfo(candidate);
}

async function logFromMenu(t: Target): Promise<void> {
  const info = await infoFor(t);
  const context = await sendToBackground({ type: "video:context", videoId: info.videoId, channelId: info.channelId });
  const container = createDialogHost();
  const open = (asNew: boolean) => {
    const latest = asNew ? undefined : context.entries[0];
    openLogDialog({
      info,
      context,
      ...(latest ? { entry: latest, onLogAgain: () => open(true) } : {}),
      container,
      onSaved: () => void refreshWatched(),
    });
  };
  open(false);
}

async function saveFromMenu(t: Target): Promise<void> {
  const info = await infoFor(t);
  const lists = await sendToBackground({ type: "lists:for-video", videoId: info.videoId });
  openSaveDialog({ info, lists, container: createDialogHost(), onSaved: () => undefined });
}

function injectItems(): void {
  const t = target;
  if (!t || Date.now() - t.at > 3000) return;
  const list = findMenuList();
  if (!list) return;
  list.querySelectorAll(":scope > [data-iytdb=menu-item]").forEach((el) => el.remove());
  const snapshot = { ...t };
  const log = menuItem("✎", "Log in iYTDB", () => {
    closeMenu(list);
    void logFromMenu(snapshot);
  });
  const save = menuItem("☆", "Save to iYTDB list", () => {
    closeMenu(list);
    void saveFromMenu(snapshot);
  });
  list.prepend(log, save);
  target = null;
}

function videoIdOf(tile: Element): string | null {
  return fromDom(tile)?.videoId ?? (tile.querySelector("a[href*='watch?v=']")?.getAttribute("href")?.match(/[?&]v=([\w-]{11})/)?.[1] ?? null);
}

/** Starts watching for ⋮ menus opened on video tiles. */
export function startMenuItems(): void {
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target as Element | null;
      // A button inside a tile that isn't a link: most likely its ⋮ menu.
      const button = el?.closest("button, yt-icon-button, [role='button']");
      const tile = el?.closest(TILES);
      if (!button || !tile || el?.closest("a[href]")) return;
      const videoId = videoIdOf(tile);
      if (!videoId) return;
      target = { videoId, tile, at: Date.now() };
      // The menu renders a moment after the click.
      let tries = 0;
      const poll = () => {
        if (!target || target.tile !== tile) return;
        if (findMenuList()) injectItems();
        else if (++tries < 20) setTimeout(poll, 75);
      };
      setTimeout(poll, 30);
    },
    true,
  );
}
