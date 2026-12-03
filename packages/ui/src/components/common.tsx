import { channelUrl, formatTimestamp, progressFraction, thumbnailUrl, videoUrl, type Channel, type Progress, type Video } from "@iytdb/core";
import { useState, type ReactNode } from "react";
import { useData } from "../data";
import { colourFor } from "../format";
import { Link } from "../router";

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card tile">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint !== undefined && <div className="hint">{hint}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Thumbnail({ video, videoId, progress, showDuration = true }: { video?: Video; videoId: string; progress?: Progress; showDuration?: boolean }) {
  // Demo videos don't exist on YouTube, which would serve a grey placeholder image.
  const [failed, setFailed] = useState(videoId.startsWith("demo"));
  const src = video?.thumbnailUrl ?? thumbnailUrl(videoId);
  const fraction = progress ? progressFraction(progress) : 0;
  return (
    <div className="thumb">
      {failed ? (
        <div className="placeholder" style={{ background: colourFor(video?.channelId ?? videoId) }} aria-hidden>
          {(video?.title ?? "?").slice(0, 1).toUpperCase()}
        </div>
      ) : (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
      {showDuration && video && video.durationSec > 0 && <span className="badge">{formatTimestamp(video.durationSec)}</span>}
      {fraction > 0 && fraction < 1 && (
        <div className="bar" aria-label={`${Math.round(fraction * 100)}% watched`}>
          <span style={{ width: `${fraction * 100}%` }} />
        </div>
      )}
    </div>
  );
}

export function Avatar({ channel, channelId, large = false }: { channel?: Channel; channelId: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const name = channel?.name ?? channelId;
  return (
    <span className={large ? "avatar lg" : "avatar"} style={{ background: colourFor(channelId) }} aria-hidden>
      {channel?.avatarUrl && !failed ? <img src={channel.avatarUrl} alt="" onError={() => setFailed(true)} /> : name.replace(/^@/, "").slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Link to a video's page inside the dashboard. */
export function VideoLink({ videoId, children, className }: { videoId: string; children: ReactNode; className?: string }) {
  return (
    <Link to={`/videos/${encodeURIComponent(videoId)}`} {...(className ? { className } : {})}>
      {children}
    </Link>
  );
}

export function ChannelLink({ channelId, children, className }: { channelId: string; children: ReactNode; className?: string }) {
  return (
    <Link to={`/creators/${encodeURIComponent(channelId)}`} {...(className ? { className } : {})}>
      {children}
    </Link>
  );
}

/** Opens the video on YouTube, optionally at a position. */
export function WatchOnYouTube({ videoId, positionSec, children, className = "btn" }: { videoId: string; positionSec?: number; children: ReactNode; className?: string }) {
  return (
    <a className={className} href={videoUrl(videoId, positionSec)} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export function ChannelOnYouTube({ channelId, children }: { channelId: string; children: ReactNode }) {
  if (channelId === "unknown") return null;
  return (
    <a className="btn" href={channelUrl(channelId)} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** A thumbnail card used in grids (continue watching, creator videos). */
export function VideoCard({ videoId, video, channel: channelProp, progress, meta }: { videoId: string; video?: Video; channel?: Channel; progress?: Progress; meta?: ReactNode }) {
  const { channels } = useData();
  const channel = channelProp ?? (video ? channels.get(video.channelId) : undefined);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <VideoLink videoId={videoId}>
        <Thumbnail videoId={videoId} {...(video ? { video } : {})} {...(progress ? { progress } : {})} />
      </VideoLink>
      <div className="stack" style={{ gap: 2 }}>
        <VideoLink videoId={videoId} className="clamp2">
          <h3>{video?.title ?? videoId}</h3>
        </VideoLink>
        {video && (
          <ChannelLink channelId={video.channelId} className="muted small ellipsis">
            {channel?.name ?? video.channelId}
          </ChannelLink>
        )}
        {meta && <div className="muted small">{meta}</div>}
      </div>
    </div>
  );
}
