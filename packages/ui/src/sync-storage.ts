import type { SyncConfig } from "@iytdb/core";

/** Where a device keeps its sync token and passphrase (never in exports or the synced data). */
export interface SyncStorage {
  load(): Promise<SyncConfig | null>;
  save(config: SyncConfig | null): Promise<void>;
}

const KEY = "iytdb-sync";

export const localSyncStorage: SyncStorage = {
  async load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as SyncConfig) : null;
    } catch {
      return null;
    }
  },
  async save(config) {
    if (config) localStorage.setItem(KEY, JSON.stringify(config));
    else localStorage.removeItem(KEY);
  },
};
