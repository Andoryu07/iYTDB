import { channelStats, dayKeyToDate, formatDuration, toDayKey, videoStats, type VideoStat } from "@iytdb/core";
import { useMemo } from "react";
import { DailyChart } from "../components/charts";
import { CategoryEditor } from "../components/CategoryEditor";
import { Avatar, ChannelOnYouTube, Empty, StatTile, VideoCard } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay, plural, relativeTime } from "../format";
import { Link } from "../router";

/** Finds a creator by id, or by @handle (links made before the creator's id was known). */
function useResolvedChannelId(param: string): string {
  const { channels } = useSnapshot();
  if (channels.has(param)) return param;
  const lower = param.toLowerCase();
  for (const c of channels.values()) if (c.id.toLowerCase() === lower || c.handle?.toLowerCase() === lower) return c.id;
  return param;
}

export function Creator({ channelId: param }: { channelId: string }) {
  const channelId = useResolvedChannelId(param);
  const { stats: data, channels, videos, progress } = useSnapshot();
  const channel = channels.get(channelId);
  const sessions = useMemo(() => data.sessions.filter((s) => s.channelId === channelId), [data, channelId]);
  const allStats = useMemo(() => channelStats(data), [data]);
  const stat = allStats.find((s) => s.channelId === channelId);
  const perVideo = useMemo(() => {
    const tracked = videoStats(sessions);
    const seen = new Set(tracked.map((v) => v.videoId));
    // Videos only logged in the diary (no tracked watch time).
    const logged: VideoStat[] = [];
    for (const e of data.diary) {
      if (seen.has(e.videoId) || videos.get(e.videoId)?.channelId !== channelId) continue;
      seen.add(e.videoId);
      const day = dayKeyToDate(e.watchedOn).getTime();
      logged.push({ videoId: e.videoId, channelId, watchedSec: 0, sessionCount: 0, firstWatchedAt: day, lastWatchedAt: day });
    }
    return [...tracked, ...logged.sort((a, b) => b.lastWatchedAt - a.lastWatchedAt)];
  }, [sessions, data, videos, channelId]);
  const loggedVideos = useMemo(() => new Set(data.diary.map((e) => e.videoId)), [data]);

  if (!stat) {
    return (
      <div className="card">
        <Empty title="Creator not found">
          <Link to="/creators" style={{ color: "var(--accent)" }}>
            Back to creators
          </Link>
        </Empty>
      </div>
    );
  }
  const rank = allStats.findIndex((s) => s.channelId === channelId) + 1;
  const first = Math.min(...perVideo.map((v) => v.firstWatchedAt));

  return (
    <>
      <div className="page-header">
        <div className="row">
          <Avatar channelId={channelId} large {...(channel ? { channel } : {})} />
          <div>
            <h1>{stat.name}</h1>
            <p>
              {channel?.handle && <span>{channel.handle} · </span>}#{rank} most watched creator
            </p>
            {channel && <CategoryEditor channel={channel} />}
          </div>
        </div>
        <ChannelOnYouTube channelId={channelId}>Open on YouTube ↗</ChannelOnYouTube>
      </div>

      <div className="grid tiles">
        <StatTile label="Watch time" value={formatDuration(stat.watchedSec)} />
        <StatTile label="Videos watched" value={stat.videoCount} hint="in your diary" />
        <StatTile label="Started" value={stat.startedCount - stat.videoCount} hint="not finished yet" />
        <StatTile label="First watched" value={<span style={{ fontSize: 18 }}>{formatDay(toDayKey(first))}</span>} hint={relativeTime(first)} />
      </div>

      <div className="section">
        <DailyChart sessions={sessions} title={`Watching ${stat.name}`} />
      </div>

      <section className="section">
        <div className="section-head">
          <h2>Videos you watched</h2>
          <span className="muted small">{plural(perVideo.length, "video")}</span>
        </div>
        <div className="grid videos">
          {perVideo.map((v) => {
            const video = videos.get(v.videoId);
            const p = progress.get(v.videoId);
            return (
              <VideoCard
                key={v.videoId}
                videoId={v.videoId}
                meta={
                  v.sessionCount > 0
                    ? `${formatDuration(v.watchedSec)} · ${plural(v.sessionCount, "day")}${loggedVideos.has(v.videoId) ? " · logged" : ""}`
                    : "Logged in diary"
                }
                {...(video ? { video } : {})}
                {...(p ? { progress: p } : {})}
              />
            );
          })}
        </div>
      </section>
    </>
  );
}
