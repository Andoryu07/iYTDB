import { channelStats, formatDuration, toDayKey, videoStats } from "@iytdb/core";
import { useMemo } from "react";
import { DailyChart } from "../components/charts";
import { Avatar, ChannelOnYouTube, Empty, StatTile, VideoCard } from "../components/common";
import { useSnapshot } from "../data";
import { formatDay, plural, relativeTime } from "../format";
import { Link } from "../router";

export function Creator({ channelId }: { channelId: string }) {
  const { data, channels, videos, progress } = useSnapshot();
  const channel = channels.get(channelId);
  const sessions = useMemo(() => data.sessions.filter((s) => s.channelId === channelId), [data, channelId]);
  const stat = useMemo(() => channelStats({ ...data, sessions })[0], [data, sessions]);
  const perVideo = useMemo(() => videoStats(sessions), [sessions]);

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
  const rank = channelStats(data).findIndex((s) => s.channelId === channelId) + 1;
  const first = Math.min(...sessions.map((s) => s.startedAt));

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
          </div>
        </div>
        <ChannelOnYouTube channelId={channelId}>Open on YouTube ↗</ChannelOnYouTube>
      </div>

      <div className="grid tiles">
        <StatTile label="Watch time" value={formatDuration(stat.watchedSec)} />
        <StatTile label="Videos watched" value={stat.videoCount} hint={`${stat.finishedCount} finished`} />
        <StatTile label="Sessions" value={stat.sessionCount} />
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
                meta={`${formatDuration(v.watchedSec)} · ${plural(v.sessionCount, "session")}`}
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
