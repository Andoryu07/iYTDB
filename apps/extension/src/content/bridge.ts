/**
 * Runs in the page's own JavaScript world so it can ask YouTube's player for
 * reliable metadata (channel id, exact duration) that the DOM does not expose.
 * It only reads; all storage happens in the extension.
 */
import { readChannelPage } from "./channel-info";
import { collectPlaylist, diagnostics, playlistTitle } from "./playlist-reader";
import {
  BRIDGE_SOURCE,
  isChannelInfoRequest,
  isContentRequest,
  isPlaylistRequest,
  type BridgeMessage,
  type ChannelInfoMessage,
  type PlaylistBridgeMessage,
  type RawPlayerInfo,
} from "./protocol";

interface YtPlayerResponse {
  microformat?: { playerMicroformatRenderer?: { category?: string } };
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
  const category = resp?.microformat?.playerMicroformatRenderer?.category;
  if (category) info.category = category;
  return info;
}

type Thumbs = { thumbnails?: { url: string; width?: number }[] };

/** YouTube's custom elements keep their render data on the element itself. */
function elementData(el: Element | null): Record<string, unknown> | undefined {
  const e = el as (Element & { data?: unknown; __data?: { data?: unknown }; polymerController?: { data?: unknown } }) | null;
  const data = e?.data ?? e?.__data?.data ?? e?.polymerController?.data;
  return data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
}

function largest(thumbs: Thumbs | undefined): string | undefined {
  const list = thumbs?.thumbnails ?? [];
  const best = [...list].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  if (!best?.url) return undefined;
  return best.url.startsWith("//") ? `https:${best.url}` : best.url;
}

/** Avatar of the channel shown under the player, if it belongs to `channelId`. */
function ownerAvatar(channelId: string | undefined): string | undefined {
  const data = elementData(document.querySelector("ytd-watch-metadata ytd-video-owner-renderer, ytd-video-owner-renderer"));
  if (!data) return undefined;
  const endpoint = data.navigationEndpoint as { browseEndpoint?: { browseId?: string } } | undefined;
  const owner = endpoint?.browseEndpoint?.browseId;
  // After in-page navigation the section may briefly still show the previous video's channel.
  if (channelId && owner && owner !== channelId) return undefined;
  return largest(data.thumbnail as Thumbs | undefined);
}

function withAvatar(info: RawPlayerInfo): RawPlayerInfo {
  const avatar = ownerAvatar(info.channelId);
  return avatar ? { ...info, channelAvatarUrl: avatar } : info;
}

function findInfo(videoId: string): RawPlayerInfo | null {
  const info = findPlayerInfo(videoId);
  return info ? withAvatar(info) : null;
}

function findPlayerInfo(videoId: string): RawPlayerInfo | null {
  const players = [
    document.getElementById("movie_player"),
    document.getElementById("shorts-player"),
    ...document.querySelectorAll(".html5-video-player"),
  ].filter(Boolean) as YtPlayerElement[];

  // The full player response (with the channel id) is the only trustworthy source.
  for (const player of players) {
    try {
      const info = fromResponse(player.getPlayerResponse?.());
      if (info?.videoId === videoId) return info;
    } catch {
      // Player API not ready yet.
    }
  }

  // First page load: YouTube embeds the initial response as a global.
  const initial = fromResponse((window as unknown as { ytInitialPlayerResponse?: YtPlayerResponse }).ytInitialPlayerResponse);
  if (initial?.videoId === videoId) return initial;

  // Lighter video data: title and author, but no channel id.
  for (const player of players) {
    try {
      const data = player.getVideoData?.();
      if (data?.video_id === videoId) {
        const fallback: RawPlayerInfo = { videoId };
        if (data.title) fallback.title = data.title;
        if (data.author) fallback.author = data.author;
        if (data.isLive) fallback.isLive = true;
        return fallback;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

const post = (message: BridgeMessage | PlaylistBridgeMessage | ChannelInfoMessage) => window.postMessage(message, window.location.origin);

window.addEventListener("message", (event) => {
  if (event.source !== window || !isChannelInfoRequest(event.data)) return;
  post({ source: BRIDGE_SOURCE, type: "channel-info", id: event.data.id, info: readChannelPage() });
});

let collecting = false;
window.addEventListener("message", (event) => {
  if (event.source !== window || !isPlaylistRequest(event.data) || collecting) return;
  const { id } = event.data;
  collecting = true;
  void collectPlaylist((count) => post({ source: BRIDGE_SOURCE, type: "playlist-progress", id, count }))
    .then((items) =>
      post({ source: BRIDGE_SOURCE, type: "playlist-items", id, title: playlistTitle(), items, ...(items.length ? {} : { diagnostics: diagnostics() }) }),
    )
    .catch((err: unknown) =>
      post({ source: BRIDGE_SOURCE, type: "playlist-items", id, title: playlistTitle(), items: [], diagnostics: { error: String(err), ...diagnostics() } }),
    )
    .finally(() => (collecting = false));
});

window.addEventListener("message", (event) => {
  if (event.source !== window || !isContentRequest(event.data)) return;
  const info = findInfo(event.data.videoId);
  if (!info) return;
  const message: BridgeMessage = { source: BRIDGE_SOURCE, type: "player-info", info };
  window.postMessage(message, window.location.origin);
});
