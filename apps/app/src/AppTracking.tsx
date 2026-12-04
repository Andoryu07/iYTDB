import { useData } from "@iytdb/ui";
import { useCallback, useEffect, useState } from "react";
import { importAppWatches, Iytdb, isNative, listenForShares, type ImportResult } from "./native";

/** Imports YouTube app playback whenever the Android app opens or comes back. */
export function AppTrackingService() {
  const { store, reload } = useData();
  useEffect(() => {
    if (!isNative()) return;
    void listenForShares();
    const run = () =>
      void importAppWatches(store)
        .then((r) => (r.imported > 0 ? reload() : undefined))
        .catch((err) => console.warn("[iYTDB] couldn't import YouTube app watches", err));
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [store, reload]);
  return null;
}

/** Settings card (Android app only): access to what the YouTube app plays. */
export function AppTrackingCard() {
  const { store, reload } = useData();
  const [granted, setGranted] = useState<boolean | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(() => void Iytdb.hasNotificationAccess().then((r) => setGranted(r.granted)), []);
  useEffect(() => {
    if (!isNative()) return;
    check();
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  if (!isNative()) return null;
  return (
    <section className="card section">
      <div className="section-head" style={{ padding: "14px 16px 0" }}>
        <h2>YouTube app tracking</h2>
        {granted && <span className="badge">On</span>}
      </div>
      <div className="settings">
        <p className="muted" style={{ margin: 0 }}>
          iYTDB can record what you watch in the YouTube app, using the title, channel and position the app shows in your phone's media
          controls. Android asks you to allow notification access for this; iYTDB only looks at YouTube's media controls. Videos are matched
          by title and channel, which works for almost all of them.
        </p>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          {!granted && (
            <button type="button" className="btn primary" onClick={() => void Iytdb.openNotificationAccessSettings()}>
              Allow access
            </button>
          )}
          {granted && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                void importAppWatches(store)
                  .then((r) => {
                    setResult(r);
                    setError(null);
                    return reload();
                  })
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
              }
            >
              Import now
            </button>
          )}
          <span className="muted small">{granted === null ? "" : granted ? "Access allowed" : "Not allowed yet"}</span>
        </div>
        {result && (
          <div className="notice" role="status">
            Imported {result.imported} {result.imported === 1 ? "watch" : "watches"}
            {result.unmatched ? `, ${result.unmatched} couldn't be matched to a video` : ""}
            {result.waiting ? `, ${result.waiting} waiting to be looked up` : ""}.
          </div>
        )}
        {error && <div className="notice error">{error}</div>}
      </div>
    </section>
  );
}
