import { normaliseTags } from "@iytdb/core";
import { useId, useState } from "react";

/** Tag chips with a text box: Enter or comma adds a tag, Backspace on an empty box removes the last. */
export function TagInput({ value, onChange, suggestions = [] }: { value: string[]; onChange(tags: string[]): void; suggestions?: string[] }) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const commit = (text: string) => {
    const next = normaliseTags([...value, ...text.split(",")]);
    if (next.length !== value.length) onChange(next);
    setDraft("");
  };
  return (
    <div className="tag-input">
      {value.map((t) => (
        <span key={t} className="tag-chip">
          #{t}
          <button type="button" className="chip-x" aria-label={`Remove tag ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>
            ×
          </button>
        </span>
      ))}
      <input
        className="tag-draft"
        list={listId}
        value={draft}
        aria-label="Add a tag"
        placeholder={value.length ? "" : "Add tags…"}
        onChange={(e) => (e.target.value.includes(",") ? commit(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft && commit(draft)}
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !value.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
