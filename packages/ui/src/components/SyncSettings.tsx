import { syncWithGist, type SyncConfig } from "@iytdb/core";
import { useEffect, useState } from "react";
import { useSnapshot } from "../data";
import { relativeTime } from "../format";
import type { SyncStorage } from "../sync-storage";

const TOKEN_URL = "https://github.com/settings/tokens/new?scopes=gist&description=iYTDB%20encrypted%20sync";

/** Settings card for end-to-end encrypted sync through a private GitHub Gist. */
export function SyncSettings({ storage }: { storage: SyncStorage }) {
  const { store, reload } = useSnapshot();
  const [config, setConfig] = useState<SyncConfig | null | undefined>(undefined);
  const [token, setToken] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    void storage.load().then(setConfig);
  }, [storage]);

  const run = async (c: SyncConfig) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await syncWithGist(store, c);
      const { lastError: _old, ...rest } = c;
      const next = { ...rest, gistId: result.gistId, lastSyncedAt: result.at };
      await storage.save(next);
      setConfig(next);
      await reload();
      setMessage({ text: result.merged ? "Synced: merged with your other devices." : "Sync is on. Use the same token and passphrase on your other devices." });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card section">
      <div className="section-head" style={{ padding: "14px 16px 0" }}>
        <h2>Encrypted sync</h2>
        {config && <span className="badge">On</span>}
      </div>
      <div className="settings">
        <p className="muted" style={{ margin: 0 }}>
          Keep several devices in step. Your history is encrypted on this device with your passphrase before it's stored in a private
          GitHub Gist, so GitHub only ever sees scrambled data. Your token and passphrase stay on this device.
        </p>
        {config === undefined ? null : config ? (
          <>
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void run(config)}>
                {busy ? "Syncing…" : "Sync now"}
              </button>
              <button
                type="button"
                className="btn ghost danger"
                disabled={busy}
                onClick={() =>
                  void storage.save(null).then(() => {
                    setConfig(null);
                    setMessage({ text: "Sync is off on this device. The encrypted gist stays on GitHub until you delete it." });
                  })
                }
              >
                Turn off on this device
              </button>
              <span className="muted small">{config.lastSyncedAt ? `Last synced ${relativeTime(config.lastSyncedAt)}` : "Not synced yet"}</span>
            </div>
            {config.lastError && !message && <div className="notice error">Last automatic sync failed: {config.lastError}</div>}
          </>
        ) : (
          <form
            className="stack"
            style={{ gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void run({ token: token.trim(), passphrase });
            }}
          >
            <label className="stack">
              <span className="muted small">
                GitHub token with only the “gist” permission ·{" "}
                <a href={TOKEN_URL} target="_blank" rel="noreferrer" style={{ color: "var(--accent-ink)" }}>
                  create one
                </a>
              </span>
              <input className="input" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-label="GitHub token" required />
            </label>
            <label className="stack">
              <span className="muted small">Passphrase (at least 8 characters, the same on every device — it can't be recovered)</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                aria-label="Sync passphrase"
                required
              />
            </label>
            <div>
              <button type="submit" className="btn primary" disabled={busy || !token.trim() || passphrase.length < 8}>
                {busy ? "Turning on…" : "Turn on sync"}
              </button>
            </div>
          </form>
        )}
        {message && (
          <div className={message.error ? "notice error" : "notice"} role="status">
            {message.text}
          </div>
        )}
      </div>
    </section>
  );
}
