/** Helpers for finding and reading YouTube's <video> element. */

import type { PlaybackSample } from "@iytdb/core";

const VIDEO_SELECTORS = [
  "#movie_player video.html5-main-video",
  "#shorts-player video",
  "ytd-reel-video-renderer[is-active] video",
  "video.html5-main-video",
  "video",
];

export function findVideoElement(doc: Document = document): HTMLVideoElement | null {
  for (const sel of VIDEO_SELECTORS) {
    const el = doc.querySelector<HTMLVideoElement>(sel);
    if (el) return el;
  }
  return null;
}

/** True while YouTube is showing an ad in the player containing the video. */
export function isAdShowing(video: HTMLVideoElement): boolean {
  const player = video.closest(".html5-video-player");
  return !!player && (player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting"));
}

export function isMiniplayerActive(doc: Document = document): boolean {
  return !!doc.querySelector("ytd-miniplayer[active], ytd-app[miniplayer-is-active]");
}

export function isPlaying(video: HTMLVideoElement): boolean {
  return !video.paused && !video.ended && video.readyState >= 2;
}

/**
 * Reads the player state. During ads the video element plays the ad, so the
 * sample reports "not playing" at the last known content position.
 */
export function readSample(video: HTMLVideoElement, lastContentPosition: number, now = Date.now()): PlaybackSample {
  const ad = isAdShowing(video);
  return {
    at: now,
    positionSec: ad ? lastContentPosition : video.currentTime,
    durationSec: Number.isFinite(video.duration) ? video.duration : 0,
    playing: !ad && isPlaying(video),
    playbackRate: video.playbackRate || 1,
  };
}

/** Resolves with the first non-null result of `find`, polling until the timeout. */
export function waitFor<T>(find: () => T | null | undefined, timeoutMs: number, intervalMs = 250): Promise<T | null> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const found = find();
      if (found) return resolve(found);
      if (Date.now() - started >= timeoutMs) return resolve(null);
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}
