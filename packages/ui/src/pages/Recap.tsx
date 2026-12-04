import { buildRecap, formatDuration, previousPeriod, ratingStars, recapPeriods, toMonthKey, type Recap as RecapData } from "@iytdb/core";
import { useMemo } from "react";
import { Avatar, ChannelLink, Empty, Thumbnail, VideoLink } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay, formatMonth, plural } from "../format";
import { navigate, useHashPath } from "../router";

function periodLabel(key: string): string {
  return key.length === 4 ? `${key} in review` : formatMonth(key);
}

function change(r: RecapData): string | null {
  if (!r.previousTotalSec) return null;
  const pct = Math.round(((r.totalSec - r.previousTotalSec) / r.previousTotalSec) * 100);
  const prev = previousPeriod(r.period).key;
  const name = prev.length === 4 ? prev : formatMonth(prev);
  return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs ${name}`;
}

const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

export function Recap() {
  const { stats, videos, channels } = useSnapshot();
  const path = useHashPath();
  const periods = useMemo(() => recapPeriods(stats), [stats]);
  const requested = new URLSearchParams(path.split("?")[1] ?? "").get("p");
  const thisMonth = toMonthKey(Date.now());
  const key = requested ?? (periods.months.includes(thisMonth) ? thisMonth : (periods.months[0] ?? thisMonth));
  const r = useMemo(() => buildRecap(stats, key), [stats, key]);
  const choose = (k: string) => navigate(`/recap?p=${k}`);

  if (!periods.months.length) {
    return (
      <div className="card">
        <Empty title="Nothing to recap yet">Watch a few videos and come back.</Empty>
      </div>
    );
  }

  const diff = change(r);
  return (
    <>
      <div className="page-header">
        <h1>Recap</h1>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <div className="segmented" role="group" aria-label="Year">
            {periods.years.map((y) => (
              <button key={y} type="button" aria-pressed={key === y} onClick={() => choose(y)}>
                {y}
              </button>
            ))}
          </div>
          <select className="select" value={key.length === 7 ? key : ""} onChange={(e) => e.target.value && choose(e.target.value)} aria-label="Month">
            <option value="">Pick a month…</option>
            {periods.months.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="recap-hero">
        <span className="recap-kicker">{periodLabel(key)}</span>
        <div className="recap-big">{formatDuration(r.totalSec)}</div>
        <span>of YouTube{diff ? <span className="recap-change"> · {diff}</span> : null}</span>
        <div className="recap-facts">
          <div>
            <strong>{r.videoCount}</strong>
            <span>videos watched</span>
          </div>
          <div>
            <strong>{r.creatorCount}</strong>
            <span>creators</span>
          </div>
          <div>
            <strong>{r.newCreatorCount}</strong>
            <span>new creators</span>
          </div>
          <div>
            <strong>
              {r.activeDays}
              <small>/{r.daysInPeriod}</small>
            </strong>
            <span>active days</span>
          </div>
          <div>
            <strong>{r.longestStreak}</strong>
            <span>day streak</span>
          </div>
        </div>
      </section>

      <div className="grid two section">
        <section className="card recap-card">
          <h2>Top creators</h2>
          <ol className="recap-rank">
            {r.topCreators.map((c, i) => (
              <li key={c.channelId}>
                <span className="recap-pos">{i + 1}</span>
                <Avatar channelId={c.channelId} {...(channels.get(c.channelId) ? { channel: channels.get(c.channelId)! } : {})} />
                <ChannelLink channelId={c.channelId} className="ellipsis" >
                  <strong>{c.name}</strong>
                </ChannelLink>
                <span className="muted small num">{formatDuration(c.watchedSec)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card recap-card">
          <h2>Most watched videos</h2>
          <ol className="recap-rank">
            {r.topVideos.map((v, i) => {
              const video = videos.get(v.videoId);
              return (
                <li key={v.videoId}>
                  <span className="recap-pos">{i + 1}</span>
                  <VideoLink videoId={v.videoId} className="recap-thumb">
                    <Thumbnail videoId={v.videoId} showDuration={false} {...(video ? { video } : {})} />
                  </VideoLink>
                  <VideoLink videoId={v.videoId} className="ellipsis">
                    <strong>{video?.title ?? v.videoId}</strong>
                  </VideoLink>
                  <span className="muted small num">{formatDuration(v.watchedSec)}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="card recap-card">
          <h2>Categories</h2>
          {r.topCategories.length ? (
            <ul className="recap-bars">
              {r.topCategories.map((c) => (
                <li key={c.category}>
                  <span className="ellipsis">{c.category}</span>
                  <div className="share" aria-hidden>
                    <span style={{ width: `${(c.watchedSec / (r.topCategories[0]?.watchedSec || 1)) * 100}%` }} />
                  </div>
                  <span className="muted small num">{formatDuration(c.watchedSec)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No categories yet.</p>
          )}
        </section>

        <section className="card recap-card">
          <h2>Highlights</h2>
          <dl className="recap-highlights">
            {r.busiestDay && (
              <>
                <dt>Biggest day</dt>
                <dd>
                  {formatDay(r.busiestDay.day, { weekday: "long", day: "numeric", month: "long" })} · {formatDuration(r.busiestDay.watchedSec)}
                </dd>
              </>
            )}
            {r.busiestMonth && (
              <>
                <dt>Biggest month</dt>
                <dd>
                  {formatMonth(r.busiestMonth.month)} · {formatDuration(r.busiestMonth.watchedSec)}
                </dd>
              </>
            )}
            {r.busiestHour !== null && (
              <>
                <dt>Favourite time</dt>
                <dd>Around {hourLabel(r.busiestHour)}</dd>
              </>
            )}
            <dt>Diary</dt>
            <dd>
              {plural(r.diaryEntries, "entry", "entries")}
              {r.rewatches ? ` · ${plural(r.rewatches, "rewatch", "rewatches")}` : ""}
              {r.liked ? ` · ${r.liked} liked` : ""}
            </dd>
            {r.averageRating !== null && (
              <>
                <dt>Average rating</dt>
                <dd>
                  <span className="stars">{ratingStars(Math.round(r.averageRating * 2) / 2 as Parameters<typeof ratingStars>[0])}</span> {r.averageRating.toFixed(1)}
                </dd>
              </>
            )}
          </dl>
          {r.highestRated.length > 0 && (
            <div className="recap-best">
              {r.highestRated.map((e) => {
                const video = videos.get(e.videoId);
                return (
                  <VideoLink key={e.id} videoId={e.videoId} className="stack">
                    <Thumbnail videoId={e.videoId} showDuration={false} {...(video ? { video } : {})} />
                    <span className="small ellipsis">{video?.title ?? e.videoId}</span>
                    <span className="stars small">{ratingStars(e.rating)}</span>
                  </VideoLink>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
