/**
 * Content script for youtube.com: notices which video is open (YouTube is a
 * single page app, so this has to follow in-page navigation) and tracks it.
 */
import { parseVideoUrl } from "@iytdb/core";
import type { VideoInfo } from "@iytdb/core";
import { channelFromUrl } from "./channel-info";
import { ChannelRing } from "./channel-ring";
import { LogBar } from "./log-ui";
import { startMenuItems } from "./menu-items";
import { setUnwatchedOnly, startWatchedTags } from "./watched-tags";
import { PlaylistButton, playlistIdFromUrl } from "./playlist-button";
import { isMiniplayerActive } from "./player";
import { sendToBackground } from "../messages";
import { hideToast, offerResume, showToast } from "./resume-toast";
import { Watch, type WatchHooks } from "./watch";

let logBar: LogBar | null = null;

function clearLogBar(): void {
  logBar?.destroy();
  logBar = null;
}

const hooks: WatchHooks = {
  onVideoEnd(watch) {
    if (logBar && watch === current) void logBar.open();
  },
  onBudgetReminder(watch, { limitSec }) {
    const hours = limitSec / 3600;
    const budget = limitSec >= 3600 ? `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h` : `${Math.round(limitSec / 60)} min`;
    showToast(
      watch.video?.closest(".html5-video-player") ?? null,
      `You've reached today's <strong>${budget}</strong> YouTube budget. Maybe time for a break?`,
      [
        { label: "OK", primary: true, onClick: () => undefined },
        { label: "Remind me in 15 min", onClick: () => void sendToBackground({ type: "budget:snooze", minutes: 15 }) },
      ],
      20_000,
    );
  },
  onOpen(watch, { decision, settings }) {
    clearLogBar();
    if (watch.info && watch.info.kind !== "short") logBar = new LogBar(watch.info);
    if (!decision.resume || !watch.video) return;
    offerResume({
      video: watch.video,
      positionSec: decision.positionSec,
      auto: settings.autoResume,
      seek: (position) => watch.seek(position),
    });
  },
};
let current: Watch | null = null;
let lastHref = "";

let playlistButton: PlaylistButton | null = null;
let playlistId: string | null = null;

function handlePlaylist(): void {
  const id = playlistIdFromUrl(location.href);
  if (id === playlistId) return;
  playlistButton?.destroy();
  playlistButton = id ? new PlaylistButton(id) : null;
  playlistId = id;
}

let channelRing: ChannelRing | null = null;

function handleChannel(): void {
  channelRing?.destroy();
  // The "show only unwatched" filter belongs to one channel page.
  setUnwatchedOnly(false);
  channelRing = channelFromUrl(location.href) ? new ChannelRing(location.href) : null;
}

function handleLocation(): void {
  if (location.href === lastHref) return;
  lastHref = location.href;
  handlePlaylist();
  handleChannel();
  const parsed = parseVideoUrl(location.href);

  if (!parsed) {
    clearLogBar();
    // Keep counting while the video continues in the miniplayer.
    if (current && isMiniplayerActive()) return;
    current?.stop();
    current = null;
    hideToast();
    return;
  }
  if (current && !current.isStopped && current.url.videoId === parsed.videoId) return;

  current?.stop();
  hideToast();
  clearLogBar();
  current = new Watch(parsed, hooks);
  void current.start();
}

for (const event of ["yt-navigate-finish", "state-navigateend"]) {
  document.addEventListener(event, () => handleLocation());
}
window.addEventListener("popstate", () => handleLocation());
// Fallback for navigations that fire none of the events above.
setInterval(handleLocation, 1000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") current?.flush();
});
window.addEventListener("pagehide", () => {
  current?.stop();
  current = null;
});

/** Lets the toolbar popup ask which video this tab is showing. */
chrome.runtime.onMessage.addListener((message: { type?: string }, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message.type === "page:current-video") {
    const info: VideoInfo | null = current && !current.isStopped ? current.info : null;
    sendResponse(info);
  }
  return false;
});

startWatchedTags();
startMenuItems();
handleLocation();
