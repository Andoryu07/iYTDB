import { continueWatching, formatDuration, formatTimestamp } from "@iytdb/core";
import { useMemo } from "react";
import { Empty, VideoCard, WatchOnYouTube } from "../components/common";
import { useSnapshot } from "../data";
import { relativeTime } from "../format";

export function Continue() {
  const { data, videos, channels, mutate } = useSnapshot();
  const list = useMemo(() => continueWatching(data.progress, data.settings.minResumeSec, 200), [data]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Continue watching</h1>
          <p>Videos you started but didn't finish. Opening one on YouTube picks up where you left off.</p>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty title="You're all caught up">Videos you stop part-way through will show up here.</Empty>
        </div>
      ) : (
        <div className="grid videos">
          {list.map((p) => {
            const video = videos.get(p.videoId);
            const channel = video ? channels.get(video.channelId) : undefined;
            const remaining = Math.max(0, p.durationSec - p.positionSec);
            return (
              <div key={p.videoId} className="stack" style={{ gap: 8 }}>
                <VideoCard
                  videoId={p.videoId}
                  progress={p}
                  meta={`${formatDuration(remaining)} left · ${relativeTime(p.updatedAt)}`}
                  {...(video ? { video } : {})}
                  {...(channel ? { channel } : {})}
                />
                <div className="row" style={{ gap: 6 }}>
                  <WatchOnYouTube videoId={p.videoId} positionSec={p.positionSec} className="btn primary small">
                    ▶ Resume at {formatTimestamp(p.positionSec)}
                  </WatchOnYouTube>
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => void mutate((store) => store.put("progress", { ...p, completed: true, updatedAt: Date.now() }))}
                    title="Hide from this list"
                  >
                    Mark as watched
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
