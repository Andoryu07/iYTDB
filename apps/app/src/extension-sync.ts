import {
  APP_SOURCE,
  createId,
  exportSnapshot,
  isExtensionMessage,
  loadSnapshot,
  mergeSnapshots,
  parseExport,
  replaceSnapshot,
  type AppToExtension,
  type ExtensionToApp,
  type Store,
} from "@iytdb/core";

/**
 * Talks to the iYTDB extension when it is installed in the same browser: the
 * extension injects a bridge into this page, and both sides merge histories.
 */

function request<T extends ExtensionToApp["type"]>(
  message: AppToExtension,
  expect: T,
  timeoutMs: number,
): Promise<Extract<ExtensionToApp, { type: T }> | null> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !isExtensionMessage(event.data) || event.data.id !== message.id) return;
      cleanup();
      if (event.data.type === "error") reject(new Error(event.data.message));
      else if (event.data.type === expect) resolve(event.data as Extract<ExtensionToApp, { type: T }>);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    window.postMessage(message, window.location.origin);
  });
}

/** Resolves with the extension's version, or null when it isn't available here. */
export async function detectExtension(timeoutMs = 800): Promise<string | null> {
  const res = await request({ source: APP_SOURCE, type: "hello", id: createId() }, "hello", timeoutMs);
  return res?.version ?? null;
}

export interface SyncResult {
  videosBefore: number;
  videosAfter: number;
  sessionsAfter: number;
}

/** Sends our history to the extension and keeps the merged result. */
export async function syncWithExtension(store: Store, timeoutMs = 30_000): Promise<SyncResult> {
  const local = await loadSnapshot(store);
  const res = await request({ source: APP_SOURCE, type: "sync", id: createId(), data: exportSnapshot(local) }, "sync-result", timeoutMs);
  if (!res) throw new Error("The extension did not answer");
  const merged = mergeSnapshots(await loadSnapshot(store), parseExport(res.data));
  await replaceSnapshot(store, merged);
  return { videosBefore: local.videos.length, videosAfter: merged.videos.length, sessionsAfter: merged.sessions.length };
}

const AUTO_KEY = "iytdb-auto-sync";
const LAST_KEY = "iytdb-last-sync";

export function getAutoSync(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setAutoSync(on: boolean): void {
  try {
    localStorage.setItem(AUTO_KEY, on ? "on" : "off");
  } catch {
    // ignore
  }
}

export function getLastSync(): number | null {
  try {
    const v = Number(localStorage.getItem(LAST_KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function setLastSync(ts: number): void {
  try {
    localStorage.setItem(LAST_KEY, String(ts));
  } catch {
    // ignore
  }
}
