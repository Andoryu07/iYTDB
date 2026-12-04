import { categoryStats, channelStats, continueWatching, formatDuration, formatTimestamp, ratingStars, sortDiary, summary } from "@iytdb/core";
import { useMemo } from "react";
import { DailyChart, HourChart } from "../components/charts";
import { GoalsCard } from "../components/Goals";
import { Avatar, ChannelLink, Empty, StatTile, VideoCard, VideoLink } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay, plural } from "../format";
import { Link } from "../router";

export function Overview() {
  const { data, stats, videos, channels } = useSnapshot();
  const s = useMemo(() => summary(stats, Date.now()), [stats]);
  const creators = useMemo(() => channelStats(stats).slice(0, 5), [stats]);
  const byCategory = useMemo(() => categoryStats(stats).filter((c) => c.watchedSec > 0 || c.videoCount > 0).slice(0, 8), [stats]);
  const resume = useMemo(() => continueWatching(data.progress, data.settings.minResumeSec, 4), [data]);
  const recent = useMemo(() => sortDiary(data.diary).slice(0, 5), [data]);

  if (data.sessions.length === 0 && data.diary.length === 0) {
    return (
      <>
        <div className="page-header">
          <h1>Overview</h1>
        </div>
        <div className="card">
          <Empty title="Nothing watched yet">
            Watch something on YouTube with the iYTDB extension installed, or import an export in{" "}
            <Link to="/settings" style={{ color: "var(--accent)" }}>
              Settings
            </Link>
            .
          </Empty>
        </div>
      </>
    );
  }

  const topTime = creators[0]?.watchedSec ?? 1;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Overview</h1>
          <p>
            {formatDuration(s.allTimeSec)} watched across {plural(s.videoCount, "video")} from {plural(s.channelCount, "creator")}.
          </p>
        </div>
      </div>

      <div className="grid tiles">
        <StatTile label="Today" value={formatDuration(s.todaySec)} />
        <StatTile label="This week" value={formatDuration(s.weekSec)} />
        <StatTile label="This month" value={formatDuration(s.monthSec)} />
        <StatTile label="All time" value={formatDuration(s.allTimeSec)} hint={`≈ ${formatDuration(s.dailyAverageSec)} a day`} />
        <StatTile label="Videos watched" value={s.videoCount.toLocaleString()} hint={`${s.startedCount.toLocaleString()} started`} />
        <StatTile label="Streak" value={plural(s.streaks.current, "day")} hint={`Longest: ${plural(s.streaks.longest, "day")}`} />
      </div>

      <GoalsCard data={data} />

      <Link to="/recap" className="recap-link">
        <span>
          <strong>Your {new Date().toLocaleDateString(undefined, { month: "long" })} recap</strong>
          <span className="muted small"> · and your year in review</span>
        </span>
        <span aria-hidden>→</span>
      </Link>

      <div className="section">
        <DailyChart sessions={stats.sessions} />
      </div>

      {resume.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Continue watching</h2>
            <Link to="/continue">See all</Link>
          </div>
          <div className="grid videos">
            {resume.map((p) => {
              const video = videos.get(p.videoId);
              const channel = video ? channels.get(video.channelId) : undefined;
              return (
                <VideoCard
                  key={p.videoId}
                  videoId={p.videoId}
                  progress={p}
                  meta={`Left off at ${formatTimestamp(p.positionSec)}`}
                  {...(video ? { video } : {})}
                  {...(channel ? { channel } : {})}
                />
              );
            })}
          </div>
        </section>
      )}

      <div className="grid two section">
        <section className="card">
          <div className="section-head" style={{ padding: "14px 16px 0" }}>
            <h2>Top creators</h2>
            <Link to="/creators">All creators</Link>
          </div>
          <ul className="list">
            {creators.map((c) => (
              <li key={c.channelId}>
                <ChannelLink channelId={c.channelId} className="row">
                  <Avatar channelId={c.channelId} {...(channels.get(c.channelId) ? { channel: channels.get(c.channelId)! } : {})} />
                  <div className="stack" style={{ flex: 1 }}>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <span className="ellipsis" style={{ fontWeight: 600 }}>
                        {c.name}
                      </span>
                      <span className="num muted">{formatDuration(c.watchedSec)}</span>
                    </div>
                    <div className="share" aria-hidden>
                      <span style={{ width: `${(c.watchedSec / topTime) * 100}%` }} />
                    </div>
                    <span className="muted small">{plural(c.videoCount, "video")} watched</span>
                  </div>
                </ChannelLink>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="section-head" style={{ padding: "14px 16px 0" }}>
            <h2>Recently logged</h2>
            <Link to="/diary">Diary</Link>
          </div>
          {recent.length === 0 ? (
            <Empty title="No diary entries yet">Finished videos are logged here automatically.</Empty>
          ) : (
            <ul className="list">
              {recent.map((e) => {
                const video = videos.get(e.videoId);
                return (
                  <li key={e.id} className="row">
                    <span className="muted small num" style={{ width: 56, flex: "none" }}>
                      {formatDay(e.watchedOn, { day: "numeric", month: "short" })}
                    </span>
                    <VideoLink videoId={e.videoId} className="ellipsis">
                      {video?.title ?? e.videoId}
                    </VideoLink>
                    {e.rating && (
                      <span className="stars" style={{ marginLeft: "auto" }} aria-label={`${e.rating} stars`}>
                        {ratingStars(e.rating)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {byCategory.length > 0 && (
        <section className="card section">
          <div className="section-head" style={{ padding: "14px 16px 0" }}>
            <h2>By category</h2>
            <Link to="/creators">Creators</Link>
          </div>
          <ul className="list">
            {byCategory.map((c) => (
              <li key={c.category} className="row category-row">
                <span style={{ width: 170, flex: "none", fontWeight: 600 }} className="ellipsis">
                  {c.category}
                </span>
                <div className="share" aria-hidden>
                  <span style={{ width: `${(c.watchedSec / (byCategory[0]?.watchedSec || 1)) * 100}%` }} />
                </div>
                <span className="num muted small" style={{ width: 150, flex: "none", textAlign: "right" }}>
                  {formatDuration(c.watchedSec)} · {plural(c.videoCount, "video")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="section">
        <HourChart sessions={stats.sessions} />
      </div>
    </>
  );
}
