import { formatDuration, formatTimestamp, hasVideo, progressFraction, ratingStars, sortDiary, sortLists, type DiaryEntry } from "@iytdb/core";
import { useMemo, useState } from "react";
import { Avatar, ChannelLink, Empty, StatTile, Thumbnail, WatchOnYouTube } from "../components/common";
import { AddToList } from "../components/AddToList";
import { DiaryEditor } from "../components/DiaryEditor";
import { useSnapshot } from "../data";
import { formatDateTime, formatDay, plural } from "../format";
import { Link, navigate } from "../router";

export function VideoPage({ videoId }: { videoId: string }) {
  const { data, stats, videos, channels, progress, mutate } = useSnapshot();
  const video = videos.get(videoId);
  const p = progress.get(videoId);
  const sessions = useMemo(() => data.sessions.filter((s) => s.videoId === videoId).sort((a, b) => b.startedAt - a.startedAt), [data, videoId]);
  const diary = useMemo(() => sortDiary(data.diary.filter((e) => e.videoId === videoId)), [data, videoId]);
  const [editing, setEditing] = useState<DiaryEntry | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const inLists = sortLists(data.lists).filter((l) => hasVideo(l, videoId));

  if (!video && sessions.length === 0) {
    return (
      <div className="card">
        <Empty title="Video not found">
          <Link to="/history" style={{ color: "var(--accent)" }}>
            Back to history
          </Link>
        </Empty>
      </div>
    );
  }

  const channelId = video?.channelId ?? sessions[0]!.channelId;
  const channel = channels.get(channelId);
  // Watch time follows the playback position (see withPositionTime).
  const total = stats.sessions.filter((s) => s.videoId === videoId).reduce((sum, s) => sum + s.watchedSec, 0);
  const canResume = p && !p.completed && p.positionSec > 0;

  const clearResume = () => mutate((store) => store.delete("progress", videoId));
  const removeVideo = async () => {
    if (!window.confirm("Remove this video and all of its watch history, resume point and diary entries?")) return;
    await mutate(async (store) => {
      await Promise.all([
        ...sessions.map((s) => store.delete("sessions", s.id)),
        ...diary.map((e) => store.delete("diary", e.id)),
        store.delete("progress", videoId),
        store.delete("videos", videoId),
      ]);
    });
    navigate("/history");
  };

  return (
    <>
      <div className="video-hero">
        <div style={{ width: "min(420px, 100%)" }}>
          <Thumbnail videoId={videoId} {...(video ? { video } : {})} {...(p ? { progress: p } : {})} />
        </div>
        <div className="stack" style={{ gap: 10, flex: 1, minWidth: 240 }}>
          <h1>{video?.title ?? videoId}</h1>
          <ChannelLink channelId={channelId} className="row">
            <Avatar channelId={channelId} {...(channel ? { channel } : {})} />
            <span style={{ fontWeight: 600 }}>{channel?.name ?? channelId}</span>
          </ChannelLink>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            {canResume ? (
              <WatchOnYouTube videoId={videoId} positionSec={p.positionSec} className="btn primary">
                ▶ Resume at {formatTimestamp(p.positionSec)}
              </WatchOnYouTube>
            ) : (
              <WatchOnYouTube videoId={videoId} className="btn primary">
                ▶ Watch on YouTube
              </WatchOnYouTube>
            )}
            {canResume && (
              <button type="button" className="btn" onClick={() => void clearResume()}>
                Forget resume point
              </button>
            )}
            <button type="button" className="btn" onClick={() => setEditing("new")}>
              + Log in diary
            </button>
            <button type="button" className="btn" onClick={() => setSaving(true)}>
              {inLists.length ? `Saved in ${inLists.length === 1 ? inLists[0]!.name : `${inLists.length} lists`}` : "+ Add to list"}
            </button>
            <button type="button" className="btn ghost danger" onClick={() => void removeVideo()}>
              Remove from history
            </button>
          </div>
        </div>
      </div>

      <div className="grid tiles section">
        <StatTile label="Watched" value={formatDuration(total)} hint={plural(sessions.length, "session")} />
        <StatTile label="Length" value={video && video.durationSec > 0 ? formatTimestamp(video.durationSec) : "—"} />
        <StatTile label="Progress" value={p ? `${Math.round(progressFraction(p) * 100)}%` : "—"} hint={p?.completed ? "Finished" : undefined} />
        <StatTile label="Diary" value={diary.length} hint={diary.length > 1 ? `${diary.length - 1} rewatches` : undefined} />
      </div>

      {diary.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Diary</h2>
          </div>
          <div className="card">
            <ul className="list">
              {diary.map((e) => (
                <li key={e.id} className="row">
                  <span className="num">{formatDay(e.watchedOn)}</span>
                  {e.rating && <span className="stars">{ratingStars(e.rating)}</span>}
                  {e.rewatch && <span className="muted small">rewatch</span>}
                  {e.note && <span className="muted ellipsis">“{e.note}”</span>}
                  <button type="button" className="btn ghost small" style={{ marginLeft: "auto" }} onClick={() => setEditing(e)}>
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Watch sessions</h2>
        </div>
        <div className="card">
          <ul className="list">
            {sessions.map((s) => (
              <li key={s.id} className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  {formatDateTime(s.startedAt)}
                  {s.device && <span className="muted small"> · {s.device}</span>}
                </span>
                <span className="muted num">
                  {formatTimestamp(s.startPositionSec)} → {formatTimestamp(s.endPositionSec)} · {formatDuration(s.watchedSec)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {saving && <AddToList videoId={videoId} onClose={() => setSaving(false)} />}
      {editing && <DiaryEditor videoId={videoId} {...(editing === "new" ? {} : { entry: editing })} onClose={() => setEditing(null)} />}
    </>
  );
}
