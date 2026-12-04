import { syncWithGist } from "@iytdb/core";
import { localSyncStorage, useData } from "@iytdb/ui";
import { useEffect } from "react";

const MIN_INTERVAL_MS = 10 * 60_000;

/** Runs encrypted sync when the app opens or comes back into view (at most every 10 minutes). */
export function GistAutoSync() {
  const { store, reload } = useData();
  useEffect(() => {
    let running = false;
    const maybeSync = async () => {
      const config = await localSyncStorage.load();
      if (!config || running || (config.lastSyncedAt && Date.now() - config.lastSyncedAt < MIN_INTERVAL_MS)) return;
      running = true;
      try {
        const result = await syncWithGist(store, config);
        const { lastError: _old, ...rest } = config;
        await localSyncStorage.save({ ...rest, gistId: result.gistId, lastSyncedAt: result.at });
        if (result.merged) await reload();
      } catch (err) {
        await localSyncStorage.save({ ...config, lastError: err instanceof Error ? err.message : String(err) });
      } finally {
        running = false;
      }
    };
    void maybeSync();
    const onVisible = () => document.visibilityState === "visible" && void maybeSync();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [store, reload]);
  return null;
}
