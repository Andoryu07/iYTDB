import { createList, sortLists } from "@iytdb/core";
import { useState } from "react";
import { Empty, Thumbnail } from "../components/common";
import { useSnapshot } from "../data";
import { plural } from "../format";
import { Link, navigate } from "../router";

export function Lists() {
  const { data, videos, mutate } = useSnapshot();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const lists = sortLists(data.lists);
  const watched = new Set(data.diary.map((e) => e.videoId));

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Lists</h1>
          <p>Your watch-later queue and your own collections of videos, each with notes.</p>
        </div>
      </div>

      <div className="grid lists-grid">
        {lists.map((l) => {
          const unwatched = l.items.filter((i) => !watched.has(i.videoId)).length;
          return (
            <Link key={l.id} to={`/lists/${encodeURIComponent(l.id)}`} className="card list-card">
              <div className="list-thumbs">
                {l.items.slice(0, 3).map((i) => {
                  const video = videos.get(i.videoId);
                  return <Thumbnail key={i.videoId} videoId={i.videoId} showDuration={false} {...(video ? { video } : {})} />;
                })}
                {l.items.length === 0 && <div className="list-empty-thumb" />}
              </div>
              <div className="stack" style={{ padding: "12px 14px" }}>
                <h2>{l.name}</h2>
                <span className="muted small">
                  {plural(l.items.length, "video")}
                  {l.builtIn && l.items.length > 0 ? ` · ${unwatched} not watched yet` : ""}
                </span>
                {l.description && <span className="muted small clamp2">{l.description}</span>}
              </div>
            </Link>
          );
        })}
      </div>

      <section className="card section new-list">
        <div className="section-head" style={{ padding: "14px 16px 0" }}>
          <h2>New list</h2>
        </div>
        <form
          className="settings"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const list = createList(name, description);
            void mutate((store) => store.put("lists", list)).then(() => navigate(`/lists/${encodeURIComponent(list.id)}`));
          }}
        >
          <input className="input" placeholder="Name, e.g. Best video essays" value={name} onChange={(e) => setName(e.target.value)} aria-label="List name" />
          <input className="input" placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} aria-label="List description" />
          <div>
            <button type="submit" className="btn primary" disabled={!name.trim()}>
              Create list
            </button>
          </div>
        </form>
      </section>
      {lists.length === 0 && <Empty title="No lists yet" />}
    </>
  );
}
