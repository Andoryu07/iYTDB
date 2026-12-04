import { decryptJson, encryptJson, isEncryptedFile } from "./crypto";
import { loadSnapshot, replaceSnapshot, type Store } from "./storage/store";
import { exportSnapshot, mergeSnapshots, parseExport } from "./transfer";

/**
 * End-to-end encrypted sync through a private GitHub Gist: the history is
 * encrypted on the device, uploaded as one file, and merged with whatever
 * other devices uploaded. GitHub only ever sees encrypted data.
 */

export const SYNC_FILE = "iytdb-sync.json";
export const SYNC_DESCRIPTION = "iYTDB encrypted sync — do not edit";

export interface SyncConfig {
  /** GitHub token allowed to manage gists ("gist" scope). */
  token: string;
  passphrase: string;
  /** Found or created on the first sync. */
  gistId?: string;
  lastSyncedAt?: number;
  /** Why the last automatic sync failed, if it did. */
  lastError?: string;
}

export interface SyncResult {
  gistId: string;
  /** True when another device's data was found and merged in. */
  merged: boolean;
  videos: number;
  diaryEntries: number;
  at: number;
}

type Fetch = typeof fetch;

interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  description?: string | null;
  files: Record<string, GistFile | undefined>;
}

export class SyncError extends Error {
  override name = "SyncError";
}

function api(config: SyncConfig, fetchFn: Fetch) {
  return async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const res = await fetchFn(`https://api.github.com${path}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (res.status === 401) throw new SyncError("GitHub didn't accept the token");
    if (res.status === 403 || res.status === 404) {
      throw new SyncError(path.startsWith("/gists/") ? "The sync gist wasn't found (or the token can't use gists)" : "The token can't use gists");
    }
    if (!res.ok) throw new SyncError(`GitHub answered ${res.status}`);
    return (await res.json()) as T;
  };
}

async function fileContent(file: GistFile | undefined, fetchFn: Fetch): Promise<string | null> {
  if (!file) return null;
  if (file.truncated && file.raw_url) {
    const res = await fetchFn(file.raw_url);
    if (!res.ok) throw new SyncError(`Couldn't download the sync file (${res.status})`);
    return res.text();
  }
  return file.content ?? null;
}

/** Downloads, decrypts and merges the other devices' data, then uploads the merged history. */
export async function syncWithGist(store: Store, config: SyncConfig, fetchFn: Fetch = fetch.bind(globalThis), now = Date.now()): Promise<SyncResult> {
  const call = api(config, fetchFn);
  let gistId = config.gistId;
  let gist: Gist | null = null;

  if (gistId) {
    gist = await call<Gist>(`/gists/${gistId}`);
  } else {
    // A first sync on this device: look for the gist another device created.
    for (let page = 1; page <= 10 && !gist; page++) {
      const gists = await call<Gist[]>(`/gists?per_page=100&page=${page}`);
      gist = gists.find((g) => g.description === SYNC_DESCRIPTION && g.files[SYNC_FILE]) ?? null;
      if (gists.length < 100) break;
    }
    if (gist) gist = await call<Gist>(`/gists/${gist.id}`);
  }

  const local = await loadSnapshot(store);
  let merged = local;
  let mergedRemote = false;
  const raw = await fileContent(gist?.files[SYNC_FILE], fetchFn);
  if (raw) {
    const parsed: unknown = JSON.parse(raw);
    if (!isEncryptedFile(parsed)) throw new SyncError("The sync gist doesn't hold an iYTDB encrypted file");
    const remote = parseExport(await decryptJson(parsed, config.passphrase));
    merged = mergeSnapshots(local, remote);
    mergedRemote = true;
    await replaceSnapshot(store, merged);
  }

  const content = JSON.stringify(await encryptJson(exportSnapshot(merged, now), config.passphrase, now));
  const files = { [SYNC_FILE]: { content } };
  if (gist) {
    await call<Gist>(`/gists/${gist.id}`, { method: "PATCH", body: JSON.stringify({ description: SYNC_DESCRIPTION, files }) });
    gistId = gist.id;
  } else {
    const created = await call<Gist>("/gists", { method: "POST", body: JSON.stringify({ description: SYNC_DESCRIPTION, public: false, files }) });
    gistId = created.id;
  }
  return { gistId: gistId!, merged: mergedRemote, videos: merged.videos.length, diaryEntries: merged.diary.length, at: now };
}
