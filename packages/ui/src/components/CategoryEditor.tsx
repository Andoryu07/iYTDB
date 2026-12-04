import { creatorCategories, knownCategories, normaliseCategories, type Channel } from "@iytdb/core";
import { useId, useMemo, useState } from "react";
import { useSnapshot } from "../data";

/** Shows a creator's categories and lets you set your own. */
export function CategoryEditor({ channel }: { channel: Channel }) {
  const { data, mutate } = useSnapshot();
  const [draft, setDraft] = useState("");
  const listId = useId();
  const own = channel.categories ?? [];
  const automatic = own.length ? [] : creatorCategories(channel, data.videos);
  const suggestions = useMemo(() => knownCategories(data), [data]);

  const save = (categories: string[]) =>
    mutate(async (store) => {
      const current = (await store.get("channels", channel.id)) ?? channel;
      const next = normaliseCategories(categories);
      const { categories: _old, ...rest } = current;
      await store.put("channels", next.length ? { ...rest, categories: next } : rest);
    });

  const add = () => {
    if (!draft.trim()) return;
    void save([...(own.length ? own : automatic), draft]);
    setDraft("");
  };

  return (
    <div className="category-editor">
      <div className="chips" aria-label="Categories">
        {own.map((c) => (
          <span key={c} className="chip static">
            {c}
            <button type="button" className="chip-x" aria-label={`Remove ${c}`} onClick={() => void save(own.filter((x) => x !== c))}>
              ×
            </button>
          </span>
        ))}
        {automatic.map((c) => (
          <span key={c} className="chip static auto" title="From YouTube's category for their videos">
            {c} <span className="muted small">· from YouTube</span>
          </span>
        ))}
        {own.length === 0 && automatic.length === 0 && <span className="muted small">No category yet</span>}
      </div>
      <form
        className="row"
        style={{ gap: 6 }}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className="input" list={listId} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a category" aria-label="Add a category" style={{ minHeight: 34, width: 200 }} />
        <datalist id={listId}>
          {suggestions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <button type="submit" className="btn small" disabled={!draft.trim()}>
          Add
        </button>
        {own.length > 0 && (
          <button type="button" className="btn ghost small" onClick={() => void save([])} title="Go back to YouTube's categories">
            Reset
          </button>
        )}
      </form>
    </div>
  );
}
