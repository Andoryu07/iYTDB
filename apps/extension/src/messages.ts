import type { ExportFile, HeartbeatResult, ResumeDecision, Settings, VideoInfo, WatchSession } from "@iytdb/core";

/** Messages sent from the YouTube content script to the background. */
export type ContentMessage =
  | { type: "video:open"; info: VideoInfo; requestedStartSec?: number }
  | { type: "video:heartbeat"; info: VideoInfo; session: WatchSession | null; positionSec: number }
  | { type: "video:metadata"; info: VideoInfo }
  | { type: "app:sync"; data: ExportFile };

export interface OpenVideoResponse {
  decision: ResumeDecision;
  settings: Settings;
}

export interface ResponseMap {
  "video:open": OpenVideoResponse;
  "video:heartbeat": HeartbeatResult | null;
  "video:metadata": null;
  "app:sync": ExportFile;
}

export type ResponseFor<M extends ContentMessage> = ResponseMap[M["type"]];

export function sendToBackground<M extends ContentMessage>(message: M): Promise<ResponseFor<M>> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: ResponseFor<M> | { error: string }) => {
      const err = chrome.runtime.lastError;
      if (err) return reject(new Error(err.message));
      if (response && typeof response === "object" && "error" in response) return reject(new Error(response.error));
      resolve(response as ResponseFor<M>);
    });
  });
}
