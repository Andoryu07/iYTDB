import { formatDuration, parseVideoUrl, tagCounts, ratingStars, thumbnailUrl, toDayKey, type Snapshot, type VideoInfo } from "@iytdb/core";
import { emptyLogValues, formatDay, LogForm, plural } from "@iytdb/ui";
import { useCallback, useEffect, useState } from "react";
import { sendToBackground, type VideoContext } from "../messages";

/** Finds the video shown in the active tab, asking its content script first. */
async function currentVideo(data: Snapshot): Promise<{ videoId: string; info: VideoInfo | null } | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const parsed = tab?.url ? parseVideoUrl(tab.url) : null;
  if (!tab?.id || !parsed) return null;

  let info: VideoInfo | null = null;
  try {
    info = await chrome.tabs.sendMessage(tab.id, { type: "page:current-video" });
  } catch {
    // Content script not ready (e.g. the tab was open before the extension loaded).
  }
  if (!info || info.videoId !== parsed.videoId) {
    const video = data.videos.find((v) => v.id === parsed.videoId);
    const channel = video && data.channels.find((c) => c.id === video.channelId);
    info =
      video && channel
        ? {
            videoId: video.id,
            title: video.title,
            durationSec: video.durationSec,
            kind: video.kind,
            channelId: channel.id,
            channelName: channel.name,
            ...(channel.handle ? { channelHandle: channel.handle } : {}),
            thumbnailUrl: video.thumbnailUrl ?? thumbnailUrl(video.id),
          }
        : null;
  }
  return { videoId: parsed.videoId, info };
}

/** "Now watching" card: the creator count and logging the video in the active tab. */
export function NowWatching({ data, openDashboard }: { data: Snapshot; openDashboard(path: string): void }) {
  const [video, setVideo] = useState<{ videoId: string; info: VideoInfo | null } | null | undefined>(undefined);
  const [context, setContext] = useState<VideoContext | null>(null);
  const [editing, setEditing] = useState<false | "latest" | "new">(false);
  const [saved, setSaved] = useState(false);

  const refresh = useCallback(async (info: VideoInfo) => {
    setContext(await sendToBackground({ type: "video:context", videoId: info.videoId, channelId: info.channelId }));
  }, []);

  useEffect(() => {
    void currentVideo(data).then((v) => {
      setVideo(v);
      if (v?.info) void refresh(v.info);
    });
  }, [data, refresh]);

  if (!video) return null;
  const info = video.info;
  if (!info) {
    return (
      <section className="now-watching">
        <h3>Now watching</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Let the video play for a moment so iYTDB can recognise it, then open this again.
        </p>
      </section>
    );
  }

  const today = toDayKey(Date.now());
  // Edit the latest entry (whatever its date) unless the user chose to log again.
  const latest = context?.entries[0];
  const target = editing === "new" ? undefined : latest;
  const creator = context?.creator;

  return (
    <section className="now-watching">
      <h3>Now watching</h3>
      <div className="card now-card">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <img className="now-thumb" src={info.thumbnailUrl ?? thumbnailUrl(info.videoId)} alt="" />
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <strong className="clamp2">{info.title}</strong>
            <span className="muted small ellipsis">{info.channelName}</span>
            {context && context.watchedSec > 0 && <span className="muted small">{formatDuration(context.watchedSec)} watched</span>}
          </div>
        </div>
        {creator && (
          <button type="button" className="creator-count" onClick={() => openDashboard(`/creators/${encodeURIComponent(creator.channelId)}`)}>
            You've watched <strong>{plural(creator.videoCount, "video")}</strong> from {creator.name}
            <span className="muted"> · {formatDuration(creator.watchedSec)}</span>
          </button>
        )}
        {editing ? (
          <LogForm
            initial={
              target
                ? emptyLogValues({ watchedOn: target.watchedOn, liked: target.liked ?? false, rewatch: target.rewatch, note: target.note ?? "", tags: target.tags ?? [], ...(target.rating ? { rating: target.rating } : {}) })
                : emptyLogValues({ rewatch: (context?.entries.length ?? 0) > 0 })
            }
            tagSuggestions={tagCounts(data.diary).map((t) => t.tag)}
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              await sendToBackground({ type: "diary:save", info, values, ...(target ? { entryId: target.id } : {}) });
              setEditing(false);
              setSaved(true);
              await refresh(info);
            }}
          />
        ) : (
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted small">
              {latest
                ? `${saved ? "Saved · " : ""}Logged ${latest.watchedOn === today ? "today" : formatDay(latest.watchedOn)}${latest.rating ? ` · ${ratingStars(latest.rating)}` : ""}${latest.liked ? " · ♥" : ""}`
                : "Not in your diary yet"}
            </span>
            <div className="row" style={{ gap: 6 }}>
              {latest && (
                <button type="button" className="btn small" title="Add another entry, e.g. for a rewatch" onClick={() => setEditing("new")}>
                  Log again
                </button>
              )}
              <button type="button" className="btn primary small" onClick={() => setEditing("latest")}>
                {latest ? "Edit log" : "Log this video"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
