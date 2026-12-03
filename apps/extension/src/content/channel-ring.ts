/** Progress ring on YouTube channel pages: how many of the creator's videos you've watched. */
import { createId, formatDuration } from "@iytdb/core";
import { sendToBackground, type ChannelContext } from "../messages";
import type { ChannelPageInfo } from "./channel-info";
import { CONTENT_SOURCE, isChannelInfoMessage, type ChannelInfoRequest } from "./protocol";
import { isUnwatchedOnly, setUnwatchedOnly } from "./watched-tags";

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; font-family: "Roboto", system-ui, sans-serif; }
.ring {
  display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px 0 3px; border: 0; border-radius: 18px;
  background: var(--pill); color: var(--text); cursor: pointer; margin-left: 8px;
}
.ring:hover, .filter:hover { background: var(--pill-hover); }
.group { display: inline-flex; align-items: center; gap: 8px; margin-left: 8px; }
.group .ring { margin-left: 0; }
.filter {
  display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border: 0; border-radius: 18px;
  background: var(--pill); color: var(--text); cursor: pointer; font-size: 14px; font-weight: 500; white-space: nowrap;
}
.filter[aria-pressed="true"] { background: var(--text); color: var(--surface); }
.floating { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; margin: 0; padding: 6px; box-shadow: 0 6px 20px rgba(0,0,0,.3); background: var(--surface); border-radius: 24px; }
svg { width: 30px; height: 30px; transform: rotate(-90deg); flex: none; }
.track { stroke: var(--track); }
.bar { stroke: var(--accent); transition: stroke-dashoffset 0.6s ease; }
.pct { position: absolute; width: 30px; text-align: center; font-size: 9px; font-weight: 700; letter-spacing: -0.02em; }
.wrap { position: relative; display: flex; align-items: center; justify-content: center; }
.text { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.2; text-align: left; }
.text strong { font-size: 13px; font-weight: 600; }
.text span { font-size: 11px; color: var(--muted); }
`;

function palette(): string {
  const dark = document.documentElement.hasAttribute("dark") || matchMedia("(prefers-color-scheme: dark)").matches;
  return dark
    ? "--text:#f1f1f1;--muted:#aaa;--pill:rgba(255,255,255,.1);--pill-hover:rgba(255,255,255,.2);--track:rgba(255,255,255,.18);--surface:#212121;--accent:#8b3dff;"
    : "--text:#0f0f0f;--muted:#606060;--pill:rgba(0,0,0,.05);--pill-hover:rgba(0,0,0,.1);--track:rgba(0,0,0,.12);--surface:#fff;--accent:#8b3dff;";
}

/** Asks the page-world bridge what this channel page shows. */
function requestChannelInfo(timeoutMs = 1000): Promise<ChannelPageInfo | null> {
  const id = createId();
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !isChannelInfoMessage(event.data) || event.data.id !== id) return;
      cleanup();
      resolve(event.data.info);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    const request: ChannelInfoRequest = { source: CONTENT_SOURCE, type: "get-channel-info", id };
    window.postMessage(request, window.location.origin);
  });
}

/** The row holding Subscribe (and Join/Community): the ring goes at its end. */
const INSIDE = ["ytd-browse:not([hidden]) yt-page-header-view-model yt-flexible-actions-view-model", "yt-page-header-view-model yt-flexible-actions-view-model"];
/** Older headers: right after these. */
const AFTER = [
  "ytd-browse:not([hidden]) #channel-header #buttons",
  "ytd-browse:not([hidden]) ytd-c4-tabbed-header-renderer #subscribe-button",
  "ytm-c4-tabbed-header-renderer .c4-tabbed-header-subscribe",
];

export function ringLabel(watched: number, info: ChannelPageInfo): { percent: number | null; text: string } {
  const total = info.videoCount;
  if (!total) return { percent: null, text: `${watched} ${watched === 1 ? "video" : "videos"} watched` };
  const percent = Math.min(100, Math.round((watched / total) * 100));
  const totalText = info.approximate ? `~${total.toLocaleString()}` : total.toLocaleString();
  return { percent, text: `${watched} of ${totalText} videos watched` };
}

export class ChannelRing {
  private host = document.createElement("div");
  private shadow: ShadowRoot;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  constructor(private readonly href: string) {
    this.host.setAttribute("data-iytdb", "channel-ring");
    this.shadow = this.host.attachShadow({ mode: "open" });
    void this.start();
  }

  destroy(): void {
    this.stopped = true;
    chrome.storage.onChanged.removeListener(this.onStorage);
    if (this.timer) clearInterval(this.timer);
    this.host.remove();
  }

  private async start(): Promise<void> {
    // The channel's data arrives a moment after in-page navigation.
    let info: ChannelPageInfo | null = null;
    for (let i = 0; i < 20 && !this.stopped; i++) {
      info = await requestChannelInfo();
      if (info && !info.stale && info.videoCount !== undefined && (info.channelId || info.handle)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (this.stopped || !info || info.stale || (!info.channelId && !info.handle)) return;
    this.info = info;
    await this.refresh();
    if (this.stopped) return;
    this.place();
    this.timer = setInterval(() => this.place(), 2000);
    // Keep the count current when videos get logged (here or in another tab).
    chrome.storage.onChanged.addListener(this.onStorage);
  }

  private info: ChannelPageInfo | null = null;
  private readonly onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "local" && changes.diaryChangedAt && !this.stopped) void this.refresh();
  };

  private async refresh(): Promise<void> {
    const info = this.info;
    if (!info) return;
    let ctx: ChannelContext;
    try {
      ctx = await sendToBackground({
        type: "channel:context",
        ...(info.channelId ? { channelId: info.channelId } : {}),
        ...(info.handle ? { handle: info.handle } : {}),
        ...(info.name ? { name: info.name } : {}),
      });
    } catch {
      return;
    }
    if (this.stopped) return;
    this.render(info, ctx);
  }

  private render(info: ChannelPageInfo, ctx: ChannelContext): void {
    const { percent, text } = ringLabel(ctx.videoCount, info);
    const r = 16;
    const circumference = 2 * Math.PI * r;
    const offset = circumference * (1 - (percent ?? 0) / 100);
    const style = document.createElement("style");
    style.textContent = STYLE;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ring";
    button.title = ctx.videoCount ? `${formatDuration(ctx.watchedSec)} watched · open in iYTDB` : "Nothing from this creator in iYTDB yet";
    button.innerHTML = `
      <span class="wrap">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle class="track" cx="20" cy="20" r="${r}" fill="none" stroke-width="4"></circle>
          <circle class="bar" cx="20" cy="20" r="${r}" fill="none" stroke-width="4" stroke-linecap="butt"
            stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"></circle>
        </svg>
        <span class="pct">${percent === null ? "–" : `${percent}%`}</span>
      </span>
      <span class="text"><strong></strong><span>iYTDB</span></span>`;
    button.querySelector("strong")!.textContent = text;
    button.setAttribute("aria-label", `${text}${percent === null ? "" : ` (${percent}%)`}`);
    if (ctx.channelId) {
      const id = ctx.channelId;
      button.addEventListener("click", () => void sendToBackground({ type: "dashboard:open", path: `/creators/${encodeURIComponent(id)}` }));
    }
    const filter = document.createElement("button");
    filter.type = "button";
    filter.className = "filter";
    const paintFilter = () => {
      const on = isUnwatchedOnly();
      filter.setAttribute("aria-pressed", String(on));
      filter.textContent = on ? "Show all videos" : "Show only unwatched";
    };
    filter.addEventListener("click", () => {
      setUnwatchedOnly(!isUnwatchedOnly());
      paintFilter();
    });
    paintFilter();
    const group = document.createElement("span");
    group.className = "group";
    group.append(button, filter);
    this.shadow.replaceChildren(style, group);
  }

  private place(): void {
    if (this.stopped || location.href !== this.href) return;
    this.host.style.cssText = `${palette()}display:inline-flex;align-items:center;align-self:center;`;
    const group = this.shadow.querySelector(".group");
    const row = INSIDE.map((s) => document.querySelector(s)).find(Boolean);
    const anchor = AFTER.map((s) => document.querySelector(s)).find(Boolean);
    if (row) {
      group?.classList.remove("floating");
      if (this.host.parentElement !== row || row.lastElementChild !== this.host) row.append(this.host);
    } else if (anchor?.parentElement) {
      group?.classList.remove("floating");
      if (this.host.previousElementSibling !== anchor) anchor.after(this.host);
    } else if (this.host.parentElement !== document.body) {
      group?.classList.add("floating");
      document.body.append(this.host);
    }
  }
}
