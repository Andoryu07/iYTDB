import { dayKeyToDate, diaryStats, tagCounts, formatTimestamp, groupDiaryByMonth, ratingStars, sortDiary, toDayKey, type DiaryEntry } from "@iytdb/core";
import { useMemo, useState } from "react";
import { ActivityCalendar } from "../components/ActivityCalendar";
import { ChannelLink, Empty, Thumbnail, VideoLink } from "../components/common";
import { DiaryEditor } from "../components/DiaryEditor";
import { HeartIcon, NoteIcon, RepeatIcon } from "../components/icons";
import { useSnapshot } from "../data";
import { formatMonth } from "../format";
import { navigate } from "../router";

type Filter = "all" | "rated" | "liked" | "rewatch";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["rated", "Rated"],
  ["liked", "Liked"],
  ["rewatch", "Rewatches"],
];

export function Diary() {
  const { data, stats: watch, videos, channels } = useSnapshot();
  const [editing, setEditing] = useState<DiaryEntry | "new" | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [year, setYear] = useState<string>("all");
  const [tag, setTag] = useState<string | null>(null);
  const tags = useMemo(() => tagCounts(data.diary), [data]);

  const thisYear = toDayKey(Date.now()).slice(0, 4);
  const stats = useMemo(() => diaryStats(data.diary), [data]);
  const years = Object.keys(stats.perYear).sort().reverse();
  const inYear = (e: DiaryEntry) => year === "all" || e.watchedOn.startsWith(year);
  const months = useMemo(
    () =>
      groupDiaryByMonth(
        data.diary.filter(
          (e) =>
            inYear(e) &&
            (!tag || (e.tags ?? []).includes(tag)) &&
            (filter === "all" || (filter === "rated" && e.rating) || (filter === "liked" && e.liked) || (filter === "rewatch" && e.rewatch)),
        ),
      ),
    [data, filter, year, tag],
  );

  const highestRated = useMemo(() => {
    const best = new Map<string, DiaryEntry>();
    for (const e of sortDiary(data.diary.filter((x) => x.rating && inYear(x))).sort((a, b) => b.rating! - a.rating!)) {
      if (!best.has(e.videoId)) best.set(e.videoId, e);
    }
    return [...best.values()].slice(0, 5);
  }, [data, year]);
  const onThisDay = useMemo(() => {
    const md = toDayKey(Date.now()).slice(5);
    return sortDiary(data.diary.filter((e) => e.watchedOn.slice(5) === md && !e.watchedOn.startsWith(thisYear)));
  }, [data, thisYear]);

  if (data.diary.length === 0) {
    return (
      <>
        <div className="page-header">
          <h1>Diary</h1>
        </div>
        <div className="card">
          <Empty title="Your diary is empty">
            Finished videos are logged automatically. Use the Log button on YouTube, or add your liked videos from your Liked videos page.
          </Empty>
        </div>
      </>
    );
  }

  const asideRow = (e: DiaryEntry, sub: string) => {
    const video = videos.get(e.videoId);
    return (
      <li key={e.id}>
        <VideoLink videoId={e.videoId} className="aside-row">
          <Thumbnail videoId={e.videoId} showDuration={false} {...(video ? { video } : {})} />
          <div className="stack" style={{ gap: 0, flex: 1 }}>
            <span className="clamp2 small" style={{ fontWeight: 650 }}>
              {video?.title ?? e.videoId}
            </span>
            <span className="muted small">{sub}</span>
          </div>
          {e.rating && <span className="score">{e.rating.toFixed(1)}</span>}
        </VideoLink>
      </li>
    );
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Diary</h1>
          <p>What you watched and when. Finished videos are added automatically.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn" onClick={() => navigate("/log")}>
            Log a link
          </button>
          <button type="button" className="btn primary" onClick={() => setEditing("new")} disabled={data.videos.length === 0}>
            + Log
          </button>
        </div>
      </div>

      <div className="diary-layout">
        <div>
          <div className="diary-stats">
            <div>
              <span className="big">{stats.entries}</span>
              <span className="label">Entries</span>
            </div>
            <div>
              <span className="big">{stats.perYear[thisYear] ?? 0}</span>
              <span className="label">In {thisYear}</span>
            </div>
            <div>
              <span className="big">{stats.liked}</span>
              <span className="label">Liked</span>
            </div>
            <div>
              <span className="big">{stats.averageRating ? stats.averageRating.toFixed(1) : "–"}</span>
              <span className="label">Avg rating</span>
            </div>
          </div>

          <ActivityCalendar sessions={watch.sessions} diary={data.diary} {...(year === "all" ? {} : { year })} />

          <div className="diary-toolbar">
            <div className="chips" role="group" aria-label="Filter">
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
            {years.length > 0 && (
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

          {tags.length > 0 && (
            <div className="chips tag-filter" role="group" aria-label="Tag">
              {tags.slice(0, 20).map((t) => (
                <button key={t.tag} type="button" className="chip" aria-pressed={tag === t.tag} onClick={() => setTag(tag === t.tag ? null : t.tag)}>
                  #{t.tag} <span className="muted">{t.count}</span>
                </button>
              ))}
            </div>
          )}

          {months.length === 0 && <Empty title="No entries">Nothing logged for this filter.</Empty>}

          {months.map((m) => (
            <section key={m.month} className="month">
              <h2 className="month-title">
                <span>{formatMonth(m.month)}</span>
                <span className="count">{m.entries.length}</span>
              </h2>
              <ul className="diary-list">
                {m.entries.map((e) => {
                  const video = videos.get(e.videoId);
                  const date = dayKeyToDate(e.watchedOn);
                  const channel = video ? channels.get(video.channelId) : undefined;
                  return (
                    <li
                      key={e.id}
                      className="diary-row"
                      role="button"
                      tabIndex={0}
                      aria-label={`Edit diary entry for ${video?.title ?? e.videoId}`}
                      onClick={(ev) => {
                        if ((ev.target as HTMLElement).closest("a")) return;
                        setEditing(e);
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          setEditing(e);
                        }
                      }}
                    >
                      <div className="diary-day">
                        <span className="day-num">{date.getDate()}</span>
                        <span className="day-name">{date.toLocaleDateString(undefined, { weekday: "short" })}</span>
                      </div>
                      <div className="diary-thumb">
                        <Thumbnail videoId={e.videoId} {...(video ? { video } : {})} />
                      </div>
                      <div className="diary-body">
                        <span className="diary-title">{video?.title ?? e.videoId}</span>
                        <span className="muted small ellipsis">
                          {video && (
                            <ChannelLink channelId={video.channelId}>{channel?.name ?? video.channelId}</ChannelLink>
                          )}
                          {video && video.durationSec > 0 && ` · ${formatTimestamp(video.durationSec)}`}
                        </span>
                        <div className="diary-meta">
                          {e.rating ? (
                            <>
                              <span className="stars" aria-label={`${e.rating} stars`}>
                                {ratingStars(e.rating)}
                              </span>
                              <span className="score">{e.rating.toFixed(1)}</span>
                            </>
                          ) : null}
                          {e.rewatch && <span className="tag">Rewatch</span>}
                          {e.tags?.length ? (
                            <span className="entry-tags">
                              {e.tags.map((t) => (
                                <span key={t}>#{t}</span>
                              ))}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="diary-icons">
                        {e.liked && (
                          <span className="fav" title="Liked">
                            <HeartIcon filled />
                          </span>
                        )}
                        {e.rewatch && (
                          <span title="Rewatch">
                            <RepeatIcon />
                          </span>
                        )}
                        {e.note && (
                          <span title={e.note}>
                            <NoteIcon />
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <aside className="diary-aside">
          {highestRated.length > 0 && (
            <section className="card aside-card">
              <h2>Highest rated {year === "all" ? "ever" : `in ${year}`}</h2>
              <ul className="aside-list">
                {highestRated.map((e) => asideRow(e, channels.get(videos.get(e.videoId)?.channelId ?? "")?.name ?? ""))}
              </ul>
            </section>
          )}
          <section className="card aside-card">
            <h2>On this day</h2>
            {onThisDay.length ? (
              <ul className="aside-list">
                {onThisDay.map((e) => {
                  const ago = Number(thisYear) - Number(e.watchedOn.slice(0, 4));
                  return asideRow(e, `${ago} ${ago === 1 ? "year" : "years"} ago`);
                })}
              </ul>
            ) : (
              <p className="muted small" style={{ margin: 0 }}>
                Nothing logged on this date in earlier years — yet.
              </p>
            )}
          </section>
        </aside>
      </div>

      {editing && <DiaryEditor {...(editing === "new" ? {} : { entry: editing })} onClose={() => setEditing(null)} />}
    </>
  );
}
