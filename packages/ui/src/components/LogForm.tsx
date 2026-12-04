import { toDayKey, type LogValues, type Rating } from "@iytdb/core";
import { useState, type ReactNode } from "react";
import { HeartIcon } from "./icons";
import { StarInput } from "./StarInput";
import { TagInput } from "./TagInput";

export interface LogFormValues extends LogValues {
  rewatch: boolean;
  note: string;
  tags: string[];
}

export interface LogFormProps {
  initial: LogFormValues;
  onSubmit(values: LogFormValues): Promise<void> | void;
  onCancel?(): void;
  onDelete?(): void;
  submitLabel?: string;
  /** Tags used before, offered while typing. */
  tagSuggestions?: string[];
  /** Rendered above the fields (e.g. a video picker). */
  children?: ReactNode;
}

export function emptyLogValues(overrides: Partial<LogFormValues> = {}): LogFormValues {
  return { watchedOn: toDayKey(Date.now()), liked: false, rewatch: false, note: "", tags: [], ...overrides };
}

/** Date, half-star rating, like, rewatch and notes: the fields of a diary log. */
export function LogForm({ initial, onSubmit, onCancel, onDelete, submitLabel = "Save", tagSuggestions = [], children }: LogFormProps) {
  const [values, setValues] = useState<LogFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<LogFormValues>) => setValues((v) => ({ ...v, ...patch }));

  return (
    <form
      className="stack log-form"
      style={{ gap: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!values.watchedOn) return setError("Pick a date.");
        setSaving(true);
        try {
          await onSubmit(values);
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }}
    >
      {children}
      <label className="stack">
        <span className="muted small">Watched on</span>
        <input className="input" type="date" value={values.watchedOn} max={toDayKey(Date.now())} onChange={(e) => set({ watchedOn: e.target.value })} required />
      </label>
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <StarInput
          value={values.rating}
          onChange={(rating: Rating | undefined) =>
            setValues(({ rating: _old, ...rest }) => (rating ? { ...rest, rating } : rest))
          }
        />
        <button type="button" className={values.liked ? "btn like on" : "btn like"} aria-pressed={values.liked} onClick={() => set({ liked: !values.liked })}>
          <HeartIcon filled={values.liked} /> Like
        </button>
      </div>
      <label className="row small">
        <input type="checkbox" checked={values.rewatch} onChange={(e) => set({ rewatch: e.target.checked })} /> I've watched this before
      </label>
      <div className="stack">
        <span className="muted small">Tags</span>
        <TagInput value={values.tags} onChange={(tags) => set({ tags })} suggestions={tagSuggestions} />
      </div>
      <label className="stack">
        <span className="muted small">Notes</span>
        <textarea className="textarea" rows={3} value={values.note} onChange={(e) => set({ note: e.target.value })} placeholder="What did you think?" />
      </label>
      {error && <div style={{ color: "var(--danger)" }}>{error}</div>}
      <div className="row" style={{ justifyContent: "space-between" }}>
        {onDelete ? (
          <button type="button" className="btn ghost danger" onClick={onDelete}>
            Delete
          </button>
        ) : (
          <span />
        )}
        <div className="row" style={{ gap: 8 }}>
          {onCancel && (
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn primary" disabled={saving}>
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
