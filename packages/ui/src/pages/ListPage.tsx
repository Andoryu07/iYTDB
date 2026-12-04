import { moveItem, removeFromList, setItemNote, sortLists, WATCH_LATER_ID, type VideoList } from "@iytdb/core";
import { useState } from "react";
import { ChannelLink, Empty, Thumbnail, VideoLink, WatchOnYouTube } from "../components/common";
import { useSnapshot } from "../data";
import { plural, relativeTime } from "../format";
import { Link, navigate } from "../router";

export function ListPage({ listId }: { listId: string }) {
  const { data, videos, channels, mutate } = useSnapshot();
  const list = sortLists(data.lists).find((l) => l.id === listId);
  const [hideWatched, setHideWatched] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const watched = new Set(data.diary.map((e) => e.videoId));

  if (!list) {
    return (
      <div className="card">
        <Empty title="List not found">
          <Link to="/lists" style={{ color: "var(--accent-ink)" }}>
            Back to lists
          </Link>
        </Empty>
      </div>
    );
  }

  const save = (next: VideoList) => mutate((store) => store.put("lists", next));
  const items = list.items.filter((i) => !hideWatched || !watched.has(i.videoId));

  return (
    <>
      <div className="page-header">
        <div style={{ flex: 1 }}>
          {editing ? (
            <form
              className="stack"
              style={{ gap: 8, maxWidth: 520 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                const { description: _old, ...rest } = list;
                void save({ ...rest, name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}), updatedAt: Date.now() }).then(() =>
                  setEditing(false),
                );
              }}
            >
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="List name" />
              <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" aria-label="List description" />
              <div className="row" style={{ gap: 8 }}>
                <button type="submit" className="btn primary small">
                  Save
                </button>
                <button type="button" className="btn small" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h1>{list.name}</h1>
              <p>
                {plural(list.items.length, "video")}
                {list.description ? ` · ${list.description}` : ""}
              </p>
            </>
          )}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <label className="row small">
            <input type="checkbox" checked={hideWatched} onChange={(e) => setHideWatched(e.target.checked)} /> Hide watched
          </label>
          {!list.builtIn && !editing && (
            <>
              <button type="button" className="btn small" onClick={() => setEditing(true)}>
                Rename
              </button>
              <button
                type="button"
                className="btn ghost danger small"
                onClick={() => {
                  if (!window.confirm(`Delete the list "${list.name}"? The videos stay in your history.`)) return;
                  void mutate((store) => store.delete("lists", list.id)).then(() => navigate("/lists"));
                }}
              >
                Delete list
              </button>
            </>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card">
          <Empty title={list.items.length ? "Everything here is watched" : "Nothing here yet"}>
            {list.id === WATCH_LATER_ID
              ? "Use Save on a YouTube video, or Add to list on a video's page, to queue it here."
              : "Add videos from their page in iYTDB or with Save on YouTube."}
          </Empty>
        </div>
      ) : (
        <ol className="card list list-items">
          {items.map((item, i) => {
            const video = videos.get(item.videoId);
            const isWatched = watched.has(item.videoId);
            return (
              <li key={item.videoId} className="row list-item">
                <span className="num muted list-pos">{i + 1}</span>
                <VideoLink videoId={item.videoId} className="mini-thumb">
                  <Thumbnail videoId={item.videoId} {...(video ? { video } : {})} />
                </VideoLink>
                <div className="stack" style={{ flex: 1 }}>
                  <VideoLink videoId={item.videoId} className="ellipsis">
                    <span style={{ fontWeight: 650 }}>{video?.title ?? item.videoId}</span>
                  </VideoLink>
                  <span className="muted small ellipsis">
                    {video && <ChannelLink channelId={video.channelId}>{channels.get(video.channelId)?.name ?? video.channelId}</ChannelLink>}
                    {` · added ${relativeTime(item.addedAt)}`}
                    {isWatched && <span className="watched-badge"> ✓ Watched</span>}
                  </span>
                  <input
                    className="input note-input"
                    defaultValue={item.note ?? ""}
                    placeholder="Add a note…"
                    aria-label={`Note for ${video?.title ?? item.videoId}`}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== (item.note ?? "")) void save(setItemNote(list, item.videoId, e.target.value));
                    }}
                  />
                </div>
                <div className="list-actions">
                  <WatchOnYouTube videoId={item.videoId} className="btn small">
                    ▶ Watch
                  </WatchOnYouTube>
                  <button type="button" className="btn ghost small" aria-label="Move up" disabled={i === 0 || hideWatched} onClick={() => void save(moveItem(list, item.videoId, -1))}>
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label="Move down"
                    disabled={i === items.length - 1 || hideWatched}
                    onClick={() => void save(moveItem(list, item.videoId, 1))}
                  >
                    ↓
                  </button>
                  <button type="button" className="btn ghost danger small" aria-label="Remove from list" onClick={() => void save(removeFromList(list, item.videoId))}>
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
