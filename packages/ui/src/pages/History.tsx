import { formatDuration, formatTimestamp, historyEntries, type HistoryEntry } from "@iytdb/core";
import { useMemo, useState } from "react";
import { ChannelLink, Empty, Thumbnail, VideoLink } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay } from "../format";

const PAGE = 100;

export function History() {
  const { data, videos, channels } = useSnapshot();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const entries = useMemo(() => {
    const durations = new Map(data.videos.map((v) => [v.id, v.durationSec]));
    const q = query.trim().toLowerCase();
    return historyEntries(data.sessions, data.progress, durations).filter((e) => {
      if (!q) return true;
      const v = videos.get(e.videoId);
      const c = channels.get(v?.channelId ?? e.channelId);
      return (v?.title ?? "").toLowerCase().includes(q) || (c?.name ?? "").toLowerCase().includes(q);
    });
  }, [data, query, videos, channels]);

  const days = useMemo(() => {
    const groups: { day: string; entries: HistoryEntry[]; total: number }[] = [];
    for (const e of entries.slice(0, limit)) {
      let g = groups[groups.length - 1];
      if (!g || g.day !== e.day) {
        g = { day: e.day, entries: [], total: 0 };
        groups.push(g);
      }
      g.entries.push(e);
      g.total += e.creditedSec;
    }
    return groups;
  }, [entries, limit]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>History</h1>
          <p>What you watched each day. Each video shows where you are in it now.</p>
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
        <section key={g.day} className="history-day">
          <h2 className="month-title">
            <span>{formatDay(g.day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
            <span className="count num">{formatDuration(g.total)}</span>
          </h2>
          <ul className="list">
            {g.entries.map((e) => {
              const video = videos.get(e.videoId);
              const channelId = video?.channelId ?? e.channelId;
              const duration = video?.durationSec ?? 0;
              const fraction = duration > 0 ? Math.min(1, e.positionSec / duration) : 0;
              return (
                <li key={e.key} className="row history-row">
                  <span className="muted small num time">{new Date(e.lastEndedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                  <VideoLink videoId={e.videoId} className="mini-thumb">
                    <Thumbnail videoId={e.videoId} showDuration={false} {...(video ? { video } : {})} />
                  </VideoLink>
                  <div className="stack" style={{ flex: 1 }}>
                    <VideoLink videoId={e.videoId} className="ellipsis">
                      <span style={{ fontWeight: 650 }}>{video?.title ?? e.videoId}</span>
                    </VideoLink>
                    <ChannelLink channelId={channelId} className="muted small ellipsis">
                      {channels.get(channelId)?.name ?? channelId}
                    </ChannelLink>
                    {duration > 0 && (
                      <div className="history-progress" aria-hidden>
                        <span style={{ width: `${fraction * 100}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="stack history-where">
                    <strong className="num">
                      {e.finished ? "Finished" : formatTimestamp(e.positionSec)}
                      {!e.finished && duration > 0 && <span className="muted"> / {formatTimestamp(duration)}</span>}
                    </strong>
                    <span className="muted small num">
                      {e.logged ? `Logged · ${formatDuration(e.creditedSec)}` : `${formatDuration(e.creditedSec)} watched`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {entries.length > limit && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button type="button" className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Show more
          </button>
        </div>
      )}
    </>
  );
}
