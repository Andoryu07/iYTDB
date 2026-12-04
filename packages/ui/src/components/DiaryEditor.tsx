import { deleteDiaryLog, saveDiaryLog, tagCounts, type DiaryEntry } from "@iytdb/core";
import { useEffect, useRef, useState } from "react";
import { useSnapshot } from "../data";
import { emptyLogValues, LogForm } from "./LogForm";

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
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open && typeof d.showModal === "function") d.showModal();
  }, []);

  const recentVideos = [...data.videos].sort((a, b) => b.updatedAt - a.updatedAt);
  const initial = entry
    ? emptyLogValues({
        watchedOn: entry.watchedOn,
        liked: entry.liked ?? false,
        rewatch: entry.rewatch,
        note: entry.note ?? "",
        tags: entry.tags ?? [],
        ...(entry.rating ? { rating: entry.rating } : {}),
      })
    : emptyLogValues({ rewatch: !!targetVideo && data.diary.some((e) => e.videoId === targetVideo) });

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} onCancel={onClose} aria-labelledby="diary-editor-title">
      <LogForm
        initial={initial}
        tagSuggestions={tagCounts(data.diary).map((t) => t.tag)}
        onCancel={onClose}
        {...(entry
          ? {
              onDelete: async () => {
                if (!window.confirm("Delete this diary entry?")) return;
                await mutate((store) => deleteDiaryLog(store, entry.id));
                onClose();
              },
            }
          : {})}
        onSubmit={async (values) => {
          if (!selected) throw new Error("Pick a video to log.");
          await mutate(async (store) => {
            await saveDiaryLog(store, { videoId: selected, values, creditFullLength: true, ...(entry ? { entryId: entry.id } : {}) });
          });
          onClose();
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
      </LogForm>
    </dialog>
  );
}
