/**
 * Injected into the iYTDB app's page so the app and the extension can merge
 * their histories. The page asks; the background does the merge.
 */
import { EXTENSION_SOURCE, isAppMessage, type ExtensionToApp } from "@iytdb/core";
import { sendToBackground } from "../messages";

function reply(message: ExtensionToApp) {
  window.postMessage(message, window.location.origin);
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin || !isAppMessage(event.data)) return;
  const msg = event.data;
  if (msg.type === "hello") {
    reply({ source: EXTENSION_SOURCE, type: "hello", id: msg.id, version: chrome.runtime.getManifest().version });
    return;
  }
  sendToBackground({ type: "app:sync", data: msg.data })
    .then((data) => reply({ source: EXTENSION_SOURCE, type: "sync-result", id: msg.id, data }))
    .catch((err: unknown) => reply({ source: EXTENSION_SOURCE, type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) }));
});
