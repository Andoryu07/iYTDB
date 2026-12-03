/** window.postMessage protocol between the page-world bridge and the content script. */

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
}

export type BridgeMessage = { source: typeof BRIDGE_SOURCE; type: "player-info"; info: RawPlayerInfo };
export type ContentRequest = { source: typeof CONTENT_SOURCE; type: "get-player-info"; videoId: string };

export function isBridgeMessage(data: unknown): data is BridgeMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as BridgeMessage).source === BRIDGE_SOURCE &&
    (data as BridgeMessage).type === "player-info" &&
    typeof (data as BridgeMessage).info?.videoId === "string"
  );
}

export function isContentRequest(data: unknown): data is ContentRequest {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as ContentRequest).source === CONTENT_SOURCE &&
    (data as ContentRequest).type === "get-player-info"
  );
}
