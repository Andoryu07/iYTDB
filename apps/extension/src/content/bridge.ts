/**
 * Runs in the page's own JavaScript world so it can ask YouTube's player for
 * reliable metadata (channel id, exact duration) that the DOM does not expose.
 * It only reads; all storage happens in the extension.
 */
import { BRIDGE_SOURCE, isContentRequest, type BridgeMessage, type RawPlayerInfo } from "./protocol";

interface YtPlayerResponse {
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    channelId?: string;
    lengthSeconds?: string;
    isLiveContent?: boolean;
    isLive?: boolean;
    thumbnail?: { thumbnails?: { url: string; width?: number }[] };
  };
}

interface YtPlayerElement extends HTMLElement {
  getPlayerResponse?: () => YtPlayerResponse | undefined;
  getVideoData?: () => { video_id?: string; title?: string; author?: string; isLive?: boolean } | undefined;
}

function fromResponse(resp: YtPlayerResponse | undefined): RawPlayerInfo | null {
  const d = resp?.videoDetails;
  if (!d?.videoId) return null;
  const thumbs = d.thumbnail?.thumbnails ?? [];
  const info: RawPlayerInfo = { videoId: d.videoId };
  if (d.title) info.title = d.title;
  if (d.author) info.author = d.author;
  if (d.channelId) info.channelId = d.channelId;
  if (d.lengthSeconds && Number(d.lengthSeconds) > 0) info.lengthSeconds = Number(d.lengthSeconds);
  if (d.isLive) info.isLive = true;
  const thumb = thumbs.find((t) => (t.width ?? 0) >= 320) ?? thumbs[thumbs.length - 1];
  if (thumb?.url) info.thumbnailUrl = thumb.url;
  return info;
}

function findInfo(videoId: string): RawPlayerInfo | null {
  const players = [
    document.getElementById("movie_player"),
    document.getElementById("shorts-player"),
    ...document.querySelectorAll(".html5-video-player"),
  ].filter(Boolean) as YtPlayerElement[];

  for (const player of players) {
    try {
      const info = fromResponse(player.getPlayerResponse?.());
      if (info?.videoId === videoId) return info;
      const data = player.getVideoData?.();
      if (data?.video_id === videoId) {
        const fallback: RawPlayerInfo = { videoId };
        if (data.title) fallback.title = data.title;
        if (data.author) fallback.author = data.author;
        if (data.isLive) fallback.isLive = true;
        return fallback;
      }
    } catch {
      // Player API not ready yet.
    }
  }

  // First page load: YouTube embeds the initial response as a global.
  const initial = fromResponse((window as unknown as { ytInitialPlayerResponse?: YtPlayerResponse }).ytInitialPlayerResponse);
  return initial?.videoId === videoId ? initial : null;
}

window.addEventListener("message", (event) => {
  if (event.source !== window || !isContentRequest(event.data)) return;
  const info = findInfo(event.data.videoId);
  if (!info) return;
  const message: BridgeMessage = { source: BRIDGE_SOURCE, type: "player-info", info };
  window.postMessage(message, window.location.origin);
});
