import { IndexedDBStore, Recorder } from "@iytdb/core";
import type { ContentMessage, OpenVideoResponse, ResponseMap } from "./messages";

const store = new IndexedDBStore();
const recorder = new Recorder(store);

async function handle(message: ContentMessage): Promise<ResponseMap[ContentMessage["type"]]> {
  switch (message.type) {
    case "video:open": {
      const decision = await recorder.openVideo(message.info, message.requestedStartSec);
      const settings = await store.getSettings();
      return { decision, settings } satisfies OpenVideoResponse;
    }
    case "video:heartbeat": {
      const settings = await store.getSettings();
      const session =
        message.session && settings.deviceName && !message.session.device
          ? { ...message.session, device: settings.deviceName }
          : message.session;
      return recorder.heartbeat(message.info, session, message.positionSec);
    }
  }
}

chrome.runtime.onMessage.addListener((message: ContentMessage, sender, sendResponse) => {
  // Only accept messages from our own content scripts and pages.
  if (sender.id !== chrome.runtime.id) return false;
  handle(message)
    .then(sendResponse)
    .catch((err: unknown) => sendResponse({ error: err instanceof Error ? err.message : String(err) }));
  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#/welcome") });
  }
});
