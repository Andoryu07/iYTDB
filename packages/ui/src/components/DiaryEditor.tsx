import { createDiaryEntry, toDayKey, updateDiaryEntry, type DiaryEntry, type Rating } from "@iytdb/core";
import { useEffect, useRef, useState } from "react";
import { useSnapshot } from "../data";
import { HeartIcon } from "./icons";
import { StarInput } from "./StarInput";

export interface DiaryEditorProps {
  /** Existing entry to edit, or a video to log a new entry for. */
  entry?: DiaryEntry;
  videoId?: string;
  onClose(): void;
}

/** Dialog for logging a watch or editing a diary entry. */
export function DiaryEditor({ entry, videoId, onClose }: DiaryEditorProps) {
  const { data, videos, mutate } = useSnapshot();
  const targetVideo = entry?.videoId ?? videoId;
  const [selected, setSelected] = useState(targetVideo ?? "");
  const [watchedOn, setWatchedOn] = useState(entry?.watchedOn ?? toDayKey(Date.now()));
  const [rating, setRating] = useState<Rating | undefined>(entry?.rating);
  const [liked, setLiked] = useState(entry?.liked ?? false);
  const [rewatch, setRewatch] = useState(entry?.rewatch ?? false);
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open && typeof d.showModal === "function") d.showModal();
  }, []);

  const recentVideos = [...data.videos].sort((a, b) => b.updatedAt - a.updatedAt);

  const save = async () => {
    if (!selected) return setError("Pick a video to log.");
    try {
      await mutate(async (store) => {
        if (entry) {
          await store.put("diary", updateDiaryEntry(entry, { watchedOn, rating: rating ?? null, liked, rewatch, note }));
        } else {
          const created = createDiaryEntry(
            { videoId: selected, watchedOn, loggedAt: Date.now(), liked, note, ...(rating ? { rating } : {}) },
            data.diary,
          );
          await store.put("diary", rewatch ? { ...created, rewatch } : created);
        }
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const remove = async () => {
    if (!entry || !window.confirm("Delete this diary entry?")) return;
    await mutate((store) => store.delete("diary", entry.id));
    onClose();
  };

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} onCancel={onClose} aria-labelledby="diary-editor-title">
      <form
        method="dialog"
        className="stack"
        style={{ gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 id="diary-editor-title">{entry ? "Edit diary entry" : "Log a watch"}</h2>
        {targetVideo ? (
          <div style={{ fontWeight: 600 }}>{videos.get(targetVideo)?.title ?? targetVideo}</div>
        ) : (
          <label className="stack">
            <span className="muted small">Video</span>
            <select className="select" value={selected} onChange={(e) => setSelected(e.target.value)} required>
              <option value="">Choose a video…</option>
              {recentVideos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="stack">
          <span className="muted small">Watched on</span>
          <input className="input" type="date" value={watchedOn} max={toDayKey(Date.now())} onChange={(e) => setWatchedOn(e.target.value)} required />
        </label>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <StarInput value={rating} onChange={setRating} />
          <button type="button" className={liked ? "btn like on" : "btn like"} aria-pressed={liked} onClick={() => setLiked((l) => !l)}>
            <HeartIcon filled={liked} /> Like
          </button>
        </div>
        <label className="row small">
          <input type="checkbox" checked={rewatch} onChange={(e) => setRewatch(e.target.checked)} /> I've watched this before
        </label>
        <label className="stack">
          <span className="muted small">Notes</span>
          <textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you think?" />
        </label>
        {error && <div style={{ color: "var(--danger)" }}>{error}</div>}
        <div className="row" style={{ justifyContent: "space-between" }}>
          {entry ? (
            <button type="button" className="btn ghost danger" onClick={() => void remove()}>
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary">
              Save
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
