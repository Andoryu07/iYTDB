import {
  candidateToInfo,
  creditFullWatch,
  createDiaryEntry,
  formatTimestamp,
  MetadataWriter,
  ratingStars,
  sortDiary,
  toDayKey,
  type DiaryEntry,
  type Rating,
  type VideoCandidate,
} from "@iytdb/core";
import { useMemo, useState } from "react";
import { Empty, Thumbnail } from "../components/common";
import { HeartIcon } from "../components/icons";
import { StarInput } from "../components/StarInput";
import { useSnapshot } from "../data";
import { formatDay, plural } from "../format";

const PAGE = 50;

interface Row {
  selected: boolean;
  watchedOn: string;
  rating?: Rating;
  liked: boolean;
  rewatch: boolean;
  note: string;
}

export interface BulkLogProps {
  /** Where the videos came from, e.g. "Liked videos". */
  title: string;
  candidates: VideoCandidate[];
  /** Start every entry as liked (for the Liked videos playlist). */
  defaultLiked?: boolean;
  /** Called after saving, with the number of entries added. */
  onFinished(added: number): void;
  onDiscard(): void;
}

/** Review a batch of videos and add the chosen ones to the diary. */
export function BulkLog({ title, candidates, defaultLiked = false, onFinished, onDiscard }: BulkLogProps) {
  const { data, mutate } = useSnapshot();
  const today = toDayKey(Date.now());

  const logged = useMemo(() => {
    const map = new Map<string, DiaryEntry>();
    for (const e of sortDiary(data.diary)) if (!map.has(e.videoId)) map.set(e.videoId, e);
    return map;
  }, [data.diary]);

  const [rows, setRows] = useState<Map<string, Row>>(
    () =>
      new Map(
        candidates.map((c) => [
          c.videoId,
          { selected: !logged.has(c.videoId), watchedOn: today, liked: defaultLiked, rewatch: logged.has(c.videoId), note: "" },
        ]),
      ),
  );
  const [hideLogged, setHideLogged] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [bulkDate, setBulkDate] = useState(today);
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [countTime, setCountTime] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates.filter(
      (c) =>
        (!hideLogged || !logged.has(c.videoId)) &&
        (!q || c.title.toLowerCase().includes(q) || (c.channelName ?? "").toLowerCase().includes(q)),
    );
  }, [candidates, hideLogged, logged, query]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = visible.slice(page * PAGE, page * PAGE + PAGE);
  const selected = candidates.filter((c) => rows.get(c.videoId)?.selected);
  const alreadyLogged = candidates.filter((c) => logged.has(c.videoId)).length;

  const update = (videoId: string, patch: Partial<Row>) =>
    setRows((prev) => {
      const next = new Map(prev);
      const row = next.get(videoId)!;
      const merged: Row = { ...row, ...patch };
      if ("rating" in patch && patch.rating === undefined) delete merged.rating;
      next.set(videoId, merged);
      return next;
    });

  const updateMany = (ids: string[], patch: Partial<Row>) =>
    setRows((prev) => {
      const next = new Map(prev);
      for (const id of ids) next.set(id, { ...next.get(id)!, ...patch });
      return next;
    });

  const save = async () => {
    setError(null);
    setSaving({ done: 0, total: selected.length });
    try {
      await mutate(async (store) => {
        const writer = new MetadataWriter(store);
        const diary = [...data.diary];
        const entries: DiaryEntry[] = [];
        const now = Date.now();
        for (const [i, candidate] of selected.entries()) {
          await writer.save(candidateToInfo(candidate), now);
          const row = rows.get(candidate.videoId)!;
          const entry = createDiaryEntry(
            {
              videoId: candidate.videoId,
              watchedOn: row.watchedOn,
              loggedAt: now + i,
              liked: row.liked,
              ...(row.rating ? { rating: row.rating } : {}),
              ...(row.note.trim() ? { note: row.note.trim() } : {}),
            },
            diary,
          );
          entry.rewatch = row.rewatch;
          entries.push(entry);
          diary.push(entry);
          if (i % 25 === 0) setSaving({ done: i, total: selected.length });
        }
        await store.putMany("diary", entries);
        if (countTime) for (const entry of entries) await creditFullWatch(store, entry, now);
      });
      onFinished(selected.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(null);
    }
  };

  if (candidates.length === 0) {
    return (
      <div className="card">
        <Empty title="Nothing to review" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Add to your diary</h1>
          <p>
            {plural(candidates.length, "video")} from <strong>{title}</strong>
            {alreadyLogged > 0 && ` · ${alreadyLogged} already in your diary`}. Pick the ones to log and adjust dates, ratings and
            notes before saving.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn ghost" onClick={onDiscard} disabled={!!saving}>
            Discard
          </button>
          <button type="button" className="btn primary" onClick={() => void save()} disabled={selected.length === 0 || !!saving}>
            {saving ? `Saving… ${saving.done}/${saving.total}` : `Add ${plural(selected.length, "video")} to diary`}
          </button>
        </div>
      </div>
      {error && <div className="notice error">{error}</div>}

      <div className="card bulk-bar">
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <strong className="num">{selected.length} selected</strong>
          <button type="button" className="btn small" onClick={() => updateMany(visible.map((c) => c.videoId), { selected: true })}>
            Select all{visible.length !== candidates.length ? " shown" : ""}
          </button>
          <button type="button" className="btn small" onClick={() => updateMany(candidates.map((c) => c.videoId), { selected: false })}>
            Select none
          </button>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <span className="muted small">For selected:</span>
          <input className="input" type="date" value={bulkDate} max={today} onChange={(e) => setBulkDate(e.target.value)} aria-label="Date for selected videos" />
          <button type="button" className="btn small" disabled={!bulkDate} onClick={() => updateMany(selected.map((c) => c.videoId), { watchedOn: bulkDate })}>
            Set date
          </button>
          <button type="button" className="btn small" onClick={() => updateMany(selected.map((c) => c.videoId), { liked: true })}>
            Like
          </button>
          <button type="button" className="btn small" onClick={() => updateMany(selected.map((c) => c.videoId), { liked: false })}>
            Unlike
          </button>
        </div>
        <label className="row small" title="Adds each video's full length to your watch time on its date">
          <input type="checkbox" checked={countTime} onChange={(e) => setCountTime(e.target.checked)} />
          Also count their full length as watch time
        </label>
      </div>

      <div className="toolbar section" style={{ marginTop: 16 }}>
        <input
          className="input"
          type="search"
          placeholder="Search titles or creators"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          aria-label="Search videos"
          style={{ flex: "1 1 240px", maxWidth: 360 }}
        />
        {alreadyLogged > 0 && (
          <label className="row small">
            <input
              type="checkbox"
              checked={hideLogged}
              onChange={(e) => {
                setHideLogged(e.target.checked);
                setPage(0);
              }}
            />
            Hide videos already in my diary
          </label>
        )}
      </div>

      <div className="card">
        <ul className="list">
          {current.map((c) => {
            const row = rows.get(c.videoId)!;
            const previous = logged.get(c.videoId);
            return (
              <li key={c.videoId} className={row.selected ? "bulk-row" : "bulk-row off"}>
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) => update(c.videoId, { selected: e.target.checked })}
                  aria-label={`Log ${c.title}`}
                />
                <div className="mini-thumb">
                  <Thumbnail videoId={c.videoId} showDuration={false} {...(c.thumbnailUrl ? { video: { id: c.videoId, title: c.title, channelId: c.channelId ?? "", durationSec: c.durationSec, kind: "video", thumbnailUrl: c.thumbnailUrl, firstSeenAt: 0, updatedAt: 0 } } : {})} />
                </div>
                <div className="stack bulk-title">
                  <span className="ellipsis" style={{ fontWeight: 600 }} title={c.title}>
                    {c.title}
                  </span>
                  <span className="muted small ellipsis">
                    {c.channelName ?? "Unknown channel"}
                    {c.durationSec > 0 && ` · ${formatTimestamp(c.durationSec)}`}
                  </span>
                  {previous && (
                    <span className="small" style={{ color: "var(--highlight)" }}>
                      In your diary: {formatDay(previous.watchedOn)}
                      {previous.rating ? ` ${ratingStars(previous.rating)}` : ""}
                    </span>
                  )}
                </div>
                <div className="bulk-fields">
                  <input
                    className="input"
                    type="date"
                    value={row.watchedOn}
                    max={today}
                    onChange={(e) => update(c.videoId, { watchedOn: e.target.value })}
                    aria-label="Watched on"
                  />
                  <StarInput value={row.rating} onChange={(rating) => update(c.videoId, { rating })} />
                  <button
                    type="button"
                    className={row.liked ? "btn small like on" : "btn small like"}
                    aria-pressed={row.liked}
                    aria-label="Like"
                    onClick={() => update(c.videoId, { liked: !row.liked })}
                  >
                    <HeartIcon filled={row.liked} />
                  </button>
                  <label className="row small" title="I've watched this before">
                    <input type="checkbox" checked={row.rewatch} onChange={(e) => update(c.videoId, { rewatch: e.target.checked })} /> Rewatch
                  </label>
                  <input
                    className="input bulk-note"
                    placeholder="Note"
                    value={row.note}
                    onChange={(e) => update(c.videoId, { note: e.target.value })}
                    aria-label="Note"
                  />
                </div>
              </li>
            );
          })}
        </ul>
        {visible.length === 0 && <Empty title="No videos match" />}
      </div>

      {pages > 1 && (
        <div className="row" style={{ justifyContent: "center", gap: 8, marginTop: 16 }}>
          <button type="button" className="btn small" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            ← Previous
          </button>
          <span className="muted small num">
            Page {page + 1} of {pages}
          </span>
          <button type="button" className="btn small" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
            Next →
          </button>
        </div>
      )}
    </>
  );
}
