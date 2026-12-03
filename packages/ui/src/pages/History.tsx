import { formatDuration, formatTimestamp, toDayKey, type WatchSession } from "@iytdb/core";
import { useMemo, useState } from "react";
import { ChannelLink, Empty, Thumbnail, VideoLink } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay } from "../format";

const PAGE = 100;

export function History() {
  const { data, videos, channels } = useSnapshot();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const sessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data.sessions]
      .filter((s) => {
        if (!q) return true;
        const v = videos.get(s.videoId);
        const c = channels.get(s.channelId);
        return (v?.title ?? "").toLowerCase().includes(q) || (c?.name ?? "").toLowerCase().includes(q);
      })
      .sort((a, b) => b.startedAt - a.startedAt);
  }, [data, query, videos, channels]);

  const days = useMemo(() => {
    const groups: { day: string; sessions: WatchSession[]; total: number }[] = [];
    for (const s of sessions.slice(0, limit)) {
      const day = toDayKey(s.startedAt);
      let g = groups[groups.length - 1];
      if (!g || g.day !== day) {
        g = { day, sessions: [], total: 0 };
        groups.push(g);
      }
      g.sessions.push(s);
      g.total += s.watchedSec;
    }
    return groups;
  }, [sessions, limit]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>History</h1>
          <p>Every time you watched something, newest first.</p>
        </div>
      </div>
      <div className="toolbar">
        <input
          className="input"
          type="search"
          placeholder="Search by title or creator"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          aria-label="Search history"
          style={{ flex: "1 1 260px", maxWidth: 420 }}
        />
      </div>
      {days.length === 0 && (
        <div className="card">
          <Empty title={query ? "No matches" : "No history yet"} />
        </div>
      )}
      {days.map((g) => (
        <section key={g.day} className="section" style={{ marginTop: 18 }}>
          <div className="section-head">
            <h2>{formatDay(g.day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
            <span className="muted small num">{formatDuration(g.total)}</span>
          </div>
          <div className="card">
            <ul className="list">
              {g.sessions.map((s) => {
                const video = videos.get(s.videoId);
                return (
                  <li key={s.id} className="row history-row">
                    <span className="muted small num time">{new Date(s.startedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                    <VideoLink videoId={s.videoId} className="mini-thumb">
                      <Thumbnail videoId={s.videoId} showDuration={false} {...(video ? { video } : {})} />
                    </VideoLink>
                    <div className="stack" style={{ flex: 1 }}>
                      <VideoLink videoId={s.videoId} className="ellipsis">
                        <span style={{ fontWeight: 550 }}>{video?.title ?? s.videoId}</span>
                      </VideoLink>
                      <ChannelLink channelId={s.channelId} className="muted small ellipsis">
                        {channels.get(s.channelId)?.name ?? s.channelId}
                      </ChannelLink>
                    </div>
                    <div className="stack" style={{ alignItems: "end", flex: "none" }}>
                      <span className="num">{formatDuration(s.watchedSec)}</span>
                      <span className="muted small num">
                        {formatTimestamp(s.startPositionSec)} → {formatTimestamp(s.endPositionSec)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ))}
      {sessions.length > limit && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button type="button" className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Show more
          </button>
        </div>
      )}
    </>
  );
}
