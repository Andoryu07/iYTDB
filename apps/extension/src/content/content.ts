/**
 * Content script for youtube.com: notices which video is open (YouTube is a
 * single page app, so this has to follow in-page navigation) and tracks it.
 */
import { parseVideoUrl } from "@iytdb/core";
import { isMiniplayerActive } from "./player";
import { hideToast, offerResume } from "./resume-toast";
import { Watch, type WatchHooks } from "./watch";

const hooks: WatchHooks = {
  onOpen(watch, { decision, settings }) {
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

function handleLocation(): void {
  if (location.href === lastHref) return;
  lastHref = location.href;
  const parsed = parseVideoUrl(location.href);

  if (!parsed) {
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

handleLocation();
