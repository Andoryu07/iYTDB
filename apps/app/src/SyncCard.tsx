import { relativeTime, useData } from "@iytdb/ui";
import { useCallback, useEffect, useState } from "react";
import { detectExtension, getAutoSync, getLastSync, setAutoSync, setLastSync, syncWithExtension } from "./extension-sync";

type Status = { state: "checking" } | { state: "missing" } | { state: "ready"; version: string };

const listeners = new Set<() => void>();
let status: Status = { state: "checking" };
let busy = false;
let lastError: string | null = null;

function setStatus(next: Status) {
  status = next;
  listeners.forEach((l) => l());
}

function useSyncState() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
}

function useSync() {
  const { store, reload } = useData();
  return useCallback(async () => {
    if (busy || status.state !== "ready") return;
    busy = true;
    lastError = null;
    listeners.forEach((l) => l());
    try {
      await syncWithExtension(store);
      setLastSync(Date.now());
      await reload();
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      busy = false;
      listeners.forEach((l) => l());
    }
  }, [store, reload]);
}

/** Detects the extension and keeps the app in sync with it in the background. */
export function AutoSync() {
  const sync = useSync();
  useEffect(() => {
    let lastRun = 0;
    const maybeSync = () => {
      if (getAutoSync() && Date.now() - lastRun > 60_000) {
        lastRun = Date.now();
        void sync();
      }
    };
    void detectExtension().then((version) => {
      setStatus(version ? { state: "ready", version } : { state: "missing" });
      if (version) maybeSync();
    });
    const onVisible = () => document.visibilityState === "visible" && maybeSync();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [sync]);
  return null;
}

/** Settings card for syncing with the browser extension. */
export function SyncCard() {
  useSyncState();
  const sync = useSync();
  const [auto, setAuto] = useState(getAutoSync);
  const last = getLastSync();

  return (
    <section className="card section">
      <div className="section-head" style={{ padding: "14px 16px 0" }}>
        <h2>Browser extension</h2>
        {status.state === "ready" && <span className="muted small">Connected · v{status.version}</span>}
      </div>
      <div className="settings">
        {status.state === "checking" && <p className="muted" style={{ margin: 0 }}>Looking for the iYTDB extension…</p>}
        {status.state === "missing" && (
          <p className="muted" style={{ margin: 0 }}>
            The iYTDB extension records what you watch. Install it in this browser and this app syncs with it automatically. On other
            devices, move your history with Export and Import below.
          </p>
        )}
        {status.state === "ready" && (
          <>
            <label className="setting">
              <span className="stack">
                <span style={{ fontWeight: 550 }}>Sync automatically</span>
                <span className="muted small">Merge with the extension's history when the app opens or comes back into view.</span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={auto}
                onChange={(e) => {
                  setAutoSync(e.target.checked);
                  setAuto(e.target.checked);
                }}
              />
            </label>
            <div className="row" style={{ gap: 12 }}>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void sync()}>
                {busy ? "Syncing…" : "Sync now"}
              </button>
              <span className="muted small">{last ? `Last synced ${relativeTime(last)}` : "Not synced yet"}</span>
            </div>
            {lastError && <div className="notice error">{lastError}</div>}
          </>
        )}
      </div>
    </section>
  );
}
