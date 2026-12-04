import {
  decryptJson,
  demoSnapshot,
  encryptJson,
  isEncryptedFile,
  type EncryptedFile,
  exportFileName,
  exportSnapshot,
  isDemoData,
  loadSnapshot,
  mergeSnapshots,
  parseExport,
  replaceSnapshot,
  type Settings as SettingsType,
  type Snapshot,
} from "@iytdb/core";
import { useRef, useState, type ReactNode } from "react";
import { useSnapshot } from "../data";
import { downloadText, readFileText } from "../download";
import { plural } from "../format";
import { SyncSettings } from "../components/SyncSettings";
import type { SyncStorage } from "../sync-storage";
import { ACCENTS, getAccent, getTheme, setAccent, setTheme, THEMES, type ThemeChoice } from "../theme";

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="setting">
      <span className="stack">
        <span style={{ fontWeight: 550 }}>{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function counts(s: Snapshot): string {
  return `${plural(s.videos.length, "video")}, ${plural(s.sessions.length, "session")}, ${plural(s.diary.length, "diary entry", "diary entries")}`;
}

export function Settings({ extra, syncStorage }: { extra?: ReactNode; syncStorage: SyncStorage }) {
  const { data, store, mutate } = useSnapshot();
  const settings = data.settings;
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme);
  const [accent, setAccentState] = useState(getAccent);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, setPending] = useState<Snapshot | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [passMode, setPassMode] = useState<"export" | "import" | null>(null);
  const [backupPass, setBackupPass] = useState("");
  const [encrypted, setEncrypted] = useState<{ name: string; file: EncryptedFile } | null>(null);

  const update = (patch: Partial<SettingsType>) => mutate((s) => s.putSettings({ ...settings, ...patch }));

  const exportData = async () => {
    const snapshot = await loadSnapshot(store);
    downloadText(exportFileName(), JSON.stringify(exportSnapshot(snapshot)));
    setMessage({ text: `Exported ${counts(snapshot)}.` });
  };

  const exportEncrypted = async () => {
    if (backupPass.length < 8) return setMessage({ text: "Use a passphrase of at least 8 characters.", error: true });
    const snapshot = await loadSnapshot(store);
    const file = await encryptJson(exportSnapshot(snapshot), backupPass);
    downloadText(exportFileName().replace(/\.json$/, ".encrypted.json"), JSON.stringify(file));
    setBackupPass("");
    setPassMode(null);
    setMessage({ text: `Exported ${counts(snapshot)}, encrypted. Keep the passphrase safe: without it the file can't be opened.` });
  };

  const decryptPending = async () => {
    if (!encrypted) return;
    try {
      const parsed = parseExport(await decryptJson(encrypted.file, backupPass));
      setEncrypted(null);
      setBackupPass("");
      setPassMode(null);
      setPending(parsed);
      setMessage({ text: `${encrypted.name}: ${counts(parsed)}. Merge it with your data or replace everything?` });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), error: true });
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFileText(file);
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      if (isEncryptedFile(json)) {
        setEncrypted({ name: file.name, file: json });
        setPassMode("import");
        setMessage({ text: `${file.name} is encrypted. Enter its passphrase to open it.` });
        return;
      }
      const parsed = parseExport(json);
      setPending(parsed);
      setMessage({ text: `${file.name}: ${counts(parsed)}. Merge it with your data or replace everything?` });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), error: true });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const applyImport = async (mode: "merge" | "replace") => {
    if (!pending) return;
    const incoming = pending;
    await mutate(async (s) => {
      const current = await loadSnapshot(s);
      await replaceSnapshot(s, mode === "merge" ? mergeSnapshots(current, incoming) : { ...incoming, settings: current.settings });
    });
    setPending(null);
    setMessage({ text: mode === "merge" ? "Import merged into your history." : "Your history was replaced by the import." });
  };

  const loadDemo = () =>
    mutate((s) => replaceSnapshot(s, { ...demoSnapshot(Date.now()), settings })).then(() => setMessage({ text: "Demo data loaded." }));

  const removeDemo = () =>
    mutate(async (s) => {
      const current = await loadSnapshot(s);
      const isDemo = (id: string) => id.startsWith("demo");
      await replaceSnapshot(s, {
        channels: current.channels.filter((c) => !isDemo(c.id)),
        videos: current.videos.filter((v) => !isDemo(v.id)),
        sessions: current.sessions.filter((x) => !isDemo(x.videoId)),
        progress: current.progress.filter((p) => !isDemo(p.videoId)),
        diary: current.diary.filter((e) => !isDemo(e.videoId)),
        lists: current.lists.map((l) => ({ ...l, items: l.items.filter((i) => !isDemo(i.videoId)) })),
        settings: current.settings,
      });
    }).then(() => setMessage({ text: "Demo data removed." }));

  const clearAll = async () => {
    if (!window.confirm("Delete your entire watch history, resume points and diary? Consider exporting first.")) return;
    await mutate(async (s) => {
      await s.clear();
      await s.putSettings(settings);
    });
    setMessage({ text: "All data deleted." });
  };

  return (
    <>
      <div className="page-header">
        <h1>Settings</h1>
      </div>

      <section className="card">
        <div className="section-head" style={{ padding: "14px 16px 0" }}>
          <h2>Tracking</h2>
        </div>
        <div className="settings">
          <Toggle
            label="Offer to resume videos"
            hint="When you reopen a video you didn't finish, offer to continue where you left off."
            checked={settings.resumeEnabled}
            onChange={(v) => void update({ resumeEnabled: v })}
          />
          <Toggle
            label="Resume automatically"
            hint="Jump straight to the saved position instead of asking."
            checked={settings.autoResume}
            onChange={(v) => void update({ autoResume: v })}
          />
          <label className="setting">
            <span className="stack">
              <span style={{ fontWeight: 550 }}>Remember positions after</span>
              <span className="muted small">Don't offer to resume videos stopped earlier than this.</span>
            </span>
            <select className="select" value={settings.minResumeSec} onChange={(e) => void update({ minResumeSec: Number(e.target.value) })}>
              {[10, 30, 60, 120, 300].map((s) => (
                <option key={s} value={s}>
                  {s < 60 ? `${s} seconds` : `${s / 60} min`}
                </option>
              ))}
            </select>
          </label>
          <Toggle
            label="Log finished videos in the diary"
            hint="Adds a diary entry automatically when you reach the end of a video."
            checked={settings.autoDiary}
            onChange={(v) => void update({ autoDiary: v })}
          />
          <Toggle
            label="Ask to log when a video ends"
            hint="Stops YouTube from autoplaying the next video and opens the log dialog instead."
            checked={settings.askToLogAtEnd}
            onChange={(v) => void update({ askToLogAtEnd: v })}
          />
          <Toggle label="Track Shorts" checked={settings.trackShorts} onChange={(v) => void update({ trackShorts: v })} />
          <label className="setting">
            <span className="stack">
              <span style={{ fontWeight: 550 }}>Device name</span>
              <span className="muted small">Shown next to sessions, handy when merging history from several devices.</span>
            </span>
            <input
              className="input"
              defaultValue={settings.deviceName ?? ""}
              placeholder="e.g. Laptop"
              onBlur={(e) => {
                const deviceName = e.target.value.trim();
                const { deviceName: _old, ...rest } = settings;
                void mutate((s) => s.putSettings(deviceName ? { ...rest, deviceName } : rest));
              }}
            />
          </label>
        </div>
      </section>

      <section className="card section">
        <div className="section-head" style={{ padding: "14px 16px 0" }}>
          <h2>Goals</h2>
        </div>
        <div className="settings">
          <label className="setting">
            <span className="stack">
              <span style={{ fontWeight: 550 }}>Daily time budget</span>
              <span className="muted small">See how much of it you've used, and get a gentle reminder on YouTube when it's reached.</span>
            </span>
            <select
              className="select"
              value={settings.dailyLimitMin ?? 0}
              onChange={(e) => {
                const value = Number(e.target.value);
                const { dailyLimitMin: _old, ...rest } = settings;
                void mutate((s) => s.putSettings(value > 0 ? { ...rest, dailyLimitMin: value } : rest));
              }}
              aria-label="Daily time budget"
            >
              <option value={0}>No budget</option>
              {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} minutes` : `${m / 60} ${m === 60 ? "hour" : "hours"}`}
                </option>
              ))}
            </select>
          </label>
          <label className="setting">
            <span className="stack">
              <span style={{ fontWeight: 550 }}>Weekly goal</span>
              <span className="muted small">Videos to finish or log each week (Monday to Sunday).</span>
            </span>
            <input
              className="input"
              type="number"
              min={0}
              max={100}
              defaultValue={settings.weeklyGoalVideos ?? ""}
              placeholder="No goal"
              aria-label="Weekly goal"
              style={{ width: 120 }}
              onBlur={(e) => {
                const value = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                const { weeklyGoalVideos: _old, ...rest } = settings;
                void mutate((s) => s.putSettings(value > 0 ? { ...rest, weeklyGoalVideos: value } : rest));
              }}
            />
          </label>
        </div>
      </section>

      <section className="card section">
        <div className="section-head" style={{ padding: "14px 16px 0" }}>
          <h2>Appearance</h2>
        </div>
        <div className="settings">
          <div className="setting">
            <span style={{ fontWeight: 600 }}>Theme</span>
            <div className="segmented" role="group" aria-label="Theme">
              {(Object.keys(THEMES) as ThemeChoice[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={theme === t}
                  onClick={() => {
                    setTheme(t);
                    setThemeState(t);
                  }}
                >
                  {THEMES[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="setting">
            <span style={{ fontWeight: 600 }}>Accent colour</span>
            <div className="swatches" role="group" aria-label="Accent colour">
              {ACCENTS.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  className="swatch"
                  style={{ background: a.value }}
                  aria-label={a.name}
                  title={a.name}
                  aria-pressed={accent === a.value}
                  onClick={() => {
                    setAccent(a.value);
                    setAccentState(a.value);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {extra}

      <SyncSettings storage={syncStorage} />

      <section className="card section">
        <div className="section-head" style={{ padding: "14px 16px 0" }}>
          <h2>Your data</h2>
          <span className="muted small">{counts(data)}</span>
        </div>
        <div className="settings">
          <p className="muted" style={{ margin: 0 }}>
            Everything stays on this device. Export a backup, or move your history between devices by exporting on one and importing
            (merging) on the other.
          </p>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="btn primary" onClick={() => void exportData()}>
              Export (JSON)
            </button>
            <button type="button" className="btn" onClick={() => setPassMode(passMode === "export" ? null : "export")}>
              Export encrypted…
            </button>
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
              Import…
            </button>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void pickFile(e.target.files?.[0])} />
            {data.sessions.length === 0 && (
              <button type="button" className="btn" onClick={() => void loadDemo()}>
                Try with demo data
              </button>
            )}
            {isDemoData(data) && (
              <button type="button" className="btn" onClick={() => void removeDemo()}>
                Remove demo data
              </button>
            )}
            <button type="button" className="btn ghost danger" onClick={() => void clearAll()}>
              Delete all data
            </button>
          </div>
          {passMode && (
            <form
              className="row"
              style={{ gap: 8, flexWrap: "wrap" }}
              onSubmit={(e) => {
                e.preventDefault();
                void (passMode === "export" ? exportEncrypted() : decryptPending());
              }}
            >
              <input
                className="input"
                type="password"
                autoComplete={passMode === "export" ? "new-password" : "current-password"}
                placeholder={passMode === "export" ? "Passphrase for the backup (8+ characters)" : "Backup passphrase"}
                value={backupPass}
                onChange={(e) => setBackupPass(e.target.value)}
                aria-label="Backup passphrase"
                style={{ flex: "1 1 260px", maxWidth: 360 }}
              />
              <button type="submit" className="btn primary">
                {passMode === "export" ? "Export encrypted" : "Open backup"}
              </button>
            </form>
          )}
          {message && (
            <div className={message.error ? "notice error" : "notice"} role="status">
              {message.text}
              {pending && (
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn primary small" onClick={() => void applyImport("merge")}>
                    Merge
                  </button>
                  <button type="button" className="btn small" onClick={() => void applyImport("replace")}>
                    Replace
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => (setPending(null), setMessage(null))}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
