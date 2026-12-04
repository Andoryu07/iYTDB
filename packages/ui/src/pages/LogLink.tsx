import {
  candidateToInfo,
  hasVideo,
  MetadataWriter,
  parseVideoUrl,
  saveDiaryLog,
  setVideoLists,
  sortLists,
  tagCounts,
  thumbnailUrl,
  WATCH_LATER_ID,
  type VideoInfo,
} from "@iytdb/core";
import { useEffect, useState } from "react";
import { Empty } from "../components/common";
import { emptyLogValues, LogForm } from "../components/LogForm";
import { useSnapshot } from "../data";
import { navigate, useHashPath } from "../router";

/** Finds a YouTube video link in shared text ("Check this out https://youtu.be/…"). */
export function videoFromSharedText(text: string): string | null {
  for (const match of text.matchAll(/https?:\/\/\S+/g)) {
    const parsed = parseVideoUrl(match[0].replace(/[)\].,!?]+$/, ""));
    if (parsed) return parsed.videoId;
  }
  const bare = parseVideoUrl(text.trim());
  return bare?.videoId ?? null;
}

async function lookup(videoId: string): Promise<{ title?: string; channelName?: string; channelHandle?: string }> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`);
    if (!res.ok) return {};
    const embed = (await res.json()) as { title?: string; author_name?: string; author_url?: string };
    const handle = embed.author_url?.match(/youtube\.com\/(@[^/?#]+)/)?.[1];
    return {
      ...(embed.title ? { title: embed.title } : {}),
      ...(embed.author_name ? { channelName: embed.author_name } : {}),
      ...(handle ? { channelHandle: decodeURIComponent(handle) } : {}),
    };
  } catch {
    return {};
  }
}

/** Log (or save) a video from a link: shared from the YouTube app, or pasted. */
export function LogLink() {
  const { data, videos, channels, mutate } = useSnapshot();
  const path = useHashPath();
  const shared = new URLSearchParams(path.split("?")[1] ?? "").get("u") ?? "";
  const [input, setInput] = useState(shared);
  const videoId = videoFromSharedText(shared);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    setInfo(null);
    setSaved(null);
    if (!videoId) return;
    const known = videos.get(videoId);
    if (known) {
      const channel = channels.get(known.channelId);
      setInfo({
        videoId,
        title: known.title,
        durationSec: known.durationSec,
        kind: known.kind,
        channelId: known.channelId,
        channelName: channel?.name ?? known.channelId,
        ...(channel?.handle ? { channelHandle: channel.handle } : {}),
        thumbnailUrl: known.thumbnailUrl ?? thumbnailUrl(videoId),
      });
      return;
    }
    let cancelled = false;
    void lookup(videoId).then((found) => {
      if (cancelled) return;
      setInfo(
        candidateToInfo({
          videoId,
          title: found.title ?? videoId,
          durationSec: 0,
          ...(found.channelName ? { channelName: found.channelName } : {}),
          ...(found.channelHandle ? { channelHandle: found.channelHandle } : {}),
          thumbnailUrl: thumbnailUrl(videoId),
        }),
      );
    });
    return () => {
      cancelled = true;
    };
    // Only when the shared video changes.
  }, [videoId]);

  const latest = videoId ? [...data.diary].filter((e) => e.videoId === videoId).sort((a, b) => b.watchedOn.localeCompare(a.watchedOn))[0] : undefined;
  const inLater = videoId ? sortLists(data.lists).some((l) => l.id === WATCH_LATER_ID && hasVideo(l, videoId)) : false;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Log a video</h1>
          <p>Share a video to iYTDB from the YouTube app, or paste its link here.</p>
        </div>
      </div>
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(`/log?u=${encodeURIComponent(input)}`);
        }}
      >
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://youtu.be/…" aria-label="YouTube link" style={{ flex: "1 1 280px" }} />
        <button type="submit" className="btn">
          Open
        </button>
      </form>

      {shared && !videoId && (
        <div className="card">
          <Empty title="That doesn't look like a YouTube video link" />
        </div>
      )}
      {videoId && !info && <div className="empty">Looking the video up…</div>}
      {info && (
        <section className="card log-link">
          <div className="row" style={{ alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
            <img src={info.thumbnailUrl ?? thumbnailUrl(info.videoId)} alt="" className="log-link-thumb" />
            <div className="stack" style={{ flex: 1, minWidth: 200 }}>
              <h2>{info.title}</h2>
              <span className="muted">{info.channelName}</span>
              {latest && <span className="muted small">Already in your diary ({latest.watchedOn})</span>}
            </div>
          </div>
          {saved ? (
            <div className="notice" role="status">
              {saved}
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button type="button" className="btn primary small" onClick={() => navigate("/diary")}>
                  Open diary
                </button>
              </div>
            </div>
          ) : (
            <LogForm
              initial={emptyLogValues({ rewatch: !!latest })}
              tagSuggestions={tagCounts(data.diary).map((t) => t.tag)}
              submitLabel="Log"
              onSubmit={async (values) => {
                await mutate(async (store) => {
                  await new MetadataWriter(store).save(info, Date.now());
                  await saveDiaryLog(store, { videoId: info.videoId, values, creditFullLength: true });
                });
                setSaved("Logged in your diary.");
              }}
            >
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn small"
                  disabled={inLater}
                  onClick={() =>
                    void mutate(async (store) => {
                      await new MetadataWriter(store).save(info, Date.now());
                      const current = sortLists(await store.getAll("lists"))
                        .filter((l) => hasVideo(l, info.videoId))
                        .map((l) => l.id);
                      await setVideoLists(store, info.videoId, [...new Set([...current, WATCH_LATER_ID])]);
                    }).then(() => setSaved("Saved to Watch later."))
                  }
                >
                  {inLater ? "In Watch later" : "☆ Save to Watch later instead"}
                </button>
              </div>
            </LogForm>
          )}
        </section>
      )}
    </>
  );
}
