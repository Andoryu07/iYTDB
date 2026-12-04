import { createList, hasVideo, setVideoLists, sortLists, WATCH_LATER_ID } from "@iytdb/core";
import { useEffect, useRef, useState } from "react";
import { useSnapshot } from "../data";

/** Dialog for putting a video in lists (including Watch later) with a note. */
export function AddToList({ videoId, onClose }: { videoId: string; onClose(): void }) {
  const { data, mutate } = useSnapshot();
  const lists = sortLists(data.lists);
  const current = lists.filter((l) => hasVideo(l, videoId)).map((l) => l.id);
  const [selected, setSelected] = useState<string[]>(current.length ? current : [WATCH_LATER_ID]);
  const [note, setNote] = useState(lists.flatMap((l) => l.items).find((i) => i.videoId === videoId)?.note ?? "");
  const [newName, setNewName] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open && typeof d.showModal === "function") d.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} onCancel={onClose} aria-labelledby="add-to-list-title">
      <form
        className="stack"
        style={{ gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void mutate(async (store) => {
            const ids = [...selected];
            if (newName.trim()) {
              const list = createList(newName);
              await store.put("lists", list);
              ids.push(list.id);
            }
            await setVideoLists(store, videoId, ids, note);
          }).then(onClose);
        }}
      >
        <h2 id="add-to-list-title">Save to lists</h2>
        <div className="stack" style={{ gap: 6 }}>
          {lists.map((l) => (
            <label key={l.id} className="row small">
              <input
                type="checkbox"
                checked={selected.includes(l.id)}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, l.id] : s.filter((x) => x !== l.id)))}
              />
              {l.name} <span className="muted">· {l.items.length}</span>
            </label>
          ))}
        </div>
        <input className="input" placeholder="Or create a new list…" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="New list name" />
        <label className="stack">
          <span className="muted small">Note</span>
          <textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why you saved it, where you left off…" />
        </label>
        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
