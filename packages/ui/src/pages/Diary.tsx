import { diaryStats, groupDiaryByMonth, ratingStars, type DiaryEntry } from "@iytdb/core";
import { useMemo, useState } from "react";
import { ChannelLink, Empty, StatTile, Thumbnail, VideoLink } from "../components/common";
import { DiaryEditor } from "../components/DiaryEditor";
import { HeartIcon, RepeatIcon } from "../components/icons";
import { useSnapshot } from "../data";
import { formatMonth, plural } from "../format";
import { dayKeyToDate } from "@iytdb/core";

type Filter = "all" | "rated" | "liked" | "rewatch";

export function Diary() {
  const { data, videos, channels } = useSnapshot();
  const [editing, setEditing] = useState<DiaryEntry | "new" | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [year, setYear] = useState<string>("all");

  const stats = useMemo(() => diaryStats(data.diary), [data]);
  const years = Object.keys(stats.perYear).sort().reverse();
  const months = useMemo(() => {
    const entries = data.diary.filter(
      (e) =>
        (year === "all" || e.watchedOn.startsWith(year)) &&
        (filter === "all" || (filter === "rated" && e.rating) || (filter === "liked" && e.liked) || (filter === "rewatch" && e.rewatch)),
    );
    return groupDiaryByMonth(entries);
  }, [data, filter, year]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Diary</h1>
          <p>A log of what you watched and when — finished videos are added automatically.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setEditing("new")} disabled={data.videos.length === 0}>
          + Log a watch
        </button>
      </div>

      <div className="grid tiles">
        <StatTile label="Entries" value={stats.entries} hint={`${stats.rewatches} rewatches`} />
        <StatTile label="Average rating" value={stats.averageRating ? stats.averageRating.toFixed(1) : "—"} hint={plural(stats.rated, "rated entry", "rated entries")} />
        <StatTile label="Liked" value={stats.liked} />
      </div>

      <div className="toolbar section">
        <div className="segmented" role="group" aria-label="Filter">
          {(
            [
              ["all", "All"],
              ["rated", "Rated"],
              ["liked", "Liked"],
              ["rewatch", "Rewatches"],
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
        {years.length > 1 && (
          <select className="select" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>

      {months.length === 0 && (
        <div className="card">
          <Empty title="No diary entries">Finish a video or log one by hand.</Empty>
        </div>
      )}

      {months.map((m) => (
        <section key={m.month} className="section" style={{ marginTop: 18 }}>
          <div className="section-head">
            <h2>{formatMonth(m.month)}</h2>
            <span className="muted small">{plural(m.entries.length, "entry", "entries")}</span>
          </div>
          <div className="card">
            <ul className="list">
              {m.entries.map((e) => {
                const video = videos.get(e.videoId);
                const date = dayKeyToDate(e.watchedOn);
                return (
                  <li key={e.id} className="row diary-row">
                    <div className="day">
                      <span className="num">{date.getDate()}</span>
                      <span className="muted small">{date.toLocaleDateString(undefined, { weekday: "short" })}</span>
                    </div>
                    <VideoLink videoId={e.videoId} className="mini-thumb">
                      <Thumbnail videoId={e.videoId} showDuration={false} {...(video ? { video } : {})} />
                    </VideoLink>
                    <div className="stack" style={{ flex: 1 }}>
                      <VideoLink videoId={e.videoId} className="ellipsis">
                        <span style={{ fontWeight: 600 }}>{video?.title ?? e.videoId}</span>
                      </VideoLink>
                      {video && (
                        <ChannelLink channelId={video.channelId} className="muted small ellipsis">
                          {channels.get(video.channelId)?.name ?? video.channelId}
                        </ChannelLink>
                      )}
                      {e.note && <span className="small ellipsis">“{e.note}”</span>}
                    </div>
                    <div className="row diary-meta">
                      {e.rating && <span className="stars" aria-label={`${e.rating} stars`}>{ratingStars(e.rating)}</span>}
                      {e.liked && (
                        <span className="liked" aria-label="Liked">
                          <HeartIcon filled />
                        </span>
                      )}
                      {e.rewatch && (
                        <span className="muted" aria-label="Rewatch" title="Rewatch">
                          <RepeatIcon />
                        </span>
                      )}
                      <button type="button" className="btn ghost small" onClick={() => setEditing(e)}>
                        Edit
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ))}

      {editing && <DiaryEditor {...(editing === "new" ? {} : { entry: editing })} onClose={() => setEditing(null)} />}
    </>
  );
}
