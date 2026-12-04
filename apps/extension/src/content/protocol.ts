/** window.postMessage protocol between the page-world bridge and the content script. */
import type { VideoCandidate } from "@iytdb/core";
import type { ChannelPageInfo } from "./channel-info";

export const BRIDGE_SOURCE = "iytdb-bridge";
export const CONTENT_SOURCE = "iytdb-content";

/** What the YouTube player itself reports about the current video. */
export interface RawPlayerInfo {
  videoId: string;
  title?: string;
  author?: string;
  channelId?: string;
  lengthSeconds?: number;
  isLive?: boolean;
  thumbnailUrl?: string;
  /** The channel's profile picture, from the owner section's page data. */
  channelAvatarUrl?: string;
  /** YouTube's category for the video ("Gaming", "Education"…). */
  category?: string;
}

export type BridgeMessage = { source: typeof BRIDGE_SOURCE; type: "player-info"; info: RawPlayerInfo };
export type ContentRequest = { source: typeof CONTENT_SOURCE; type: "get-player-info"; videoId: string };

export type PlaylistBridgeMessage =
  | { source: typeof BRIDGE_SOURCE; type: "playlist-progress"; id: string; count: number }
  | { source: typeof BRIDGE_SOURCE; type: "playlist-items"; id: string; title: string; items: VideoCandidate[]; diagnostics?: unknown };
export type PlaylistRequest = { source: typeof CONTENT_SOURCE; type: "collect-playlist"; id: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function isBridgeMessage(data: unknown): data is BridgeMessage {
  return isObj(data) && data.source === BRIDGE_SOURCE && data.type === "player-info" && isObj(data.info) && typeof data.info.videoId === "string";
}

export function isContentRequest(data: unknown): data is ContentRequest {
  return isObj(data) && data.source === CONTENT_SOURCE && data.type === "get-player-info" && typeof data.videoId === "string";
}

export function isPlaylistMessage(data: unknown): data is PlaylistBridgeMessage {
  return isObj(data) && data.source === BRIDGE_SOURCE && (data.type === "playlist-progress" || data.type === "playlist-items") && typeof data.id === "string";
}

export function isPlaylistRequest(data: unknown): data is PlaylistRequest {
  return isObj(data) && data.source === CONTENT_SOURCE && data.type === "collect-playlist" && typeof data.id === "string";
}

export type ChannelInfoRequest = { source: typeof CONTENT_SOURCE; type: "get-channel-info"; id: string };
export type ChannelInfoMessage = { source: typeof BRIDGE_SOURCE; type: "channel-info"; id: string; info: ChannelPageInfo };

export function isChannelInfoRequest(data: unknown): data is ChannelInfoRequest {
  return isObj(data) && data.source === CONTENT_SOURCE && data.type === "get-channel-info" && typeof data.id === "string";
}

export function isChannelInfoMessage(data: unknown): data is ChannelInfoMessage {
  return isObj(data) && data.source === BRIDGE_SOURCE && data.type === "channel-info" && typeof data.id === "string" && isObj(data.info);
}
