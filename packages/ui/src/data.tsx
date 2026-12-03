import { indexById, loadSnapshot, withPositionTime, type Channel, type Progress, type Snapshot, type Store, type Video } from "@iytdb/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface DataContextValue {
  store: Store;
  data: Snapshot | null;
  /**
   * The same data with watch time following the playback position (one session
   * per video per day). Use it for statistics; use `data` for raw sessions.
   */
  stats: Snapshot | null;
  error: Error | null;
  videos: Map<string, Video>;
  channels: Map<string, Channel>;
  progress: Map<string, Progress>;
  /** Re-reads everything from the store. */
  reload(): Promise<void>;
  /** Runs a change against the store, then reloads. */
  mutate(change: (store: Store) => Promise<void>): Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export interface DataProviderProps {
  store: Store;
  /** How often to re-read data recorded elsewhere (e.g. by the extension), ms. */
  refreshMs?: number;
  /** Called after every change made through mutate(), e.g. to notify other tabs. */
  onChange?(): void;
  children: ReactNode;
}

export function DataProvider({ store, refreshMs = 15_000, onChange, children }: DataProviderProps) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await loadSnapshot(store));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [store]);

  const mutate = useCallback(
    async (change: (store: Store) => Promise<void>) => {
      await change(store);
      onChange?.();
      await reload();
    },
    [store, reload, onChange],
  );

  useEffect(() => {
    void reload();
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    const timer = refreshMs > 0 ? setInterval(() => document.visibilityState === "visible" && void reload(), refreshMs) : null;
    return () => {
      window.removeEventListener("focus", onFocus);
      if (timer) clearInterval(timer);
    };
  }, [reload, refreshMs]);

  const value = useMemo<DataContextValue>(
    () => ({
      store,
      data,
      stats: data ? withPositionTime(data) : null,
      error,
      videos: indexById(data?.videos ?? []),
      channels: indexById(data?.channels ?? []),
      progress: new Map((data?.progress ?? []).map((p) => [p.videoId, p])),
      reload,
      mutate,
    }),
    [store, data, error, reload, mutate],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}

/** Like useData, but only once the first load has finished. */
export function useSnapshot(): DataContextValue & { data: Snapshot; stats: Snapshot } {
  const ctx = useData();
  if (!ctx.data || !ctx.stats) throw new Error("Snapshot not loaded yet");
  return ctx as DataContextValue & { data: Snapshot; stats: Snapshot };
}
