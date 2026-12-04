import "@iytdb/ui/styles.css";
import "./popup.css";
import {
  channelStats,
  continueWatching,
  formatDuration,
  formatTimestamp,
  IndexedDBStore,
  loadSnapshot,
  startOfDay,
  summary,
  videoUrl,
  withPositionTime,
  type Snapshot,
} from "@iytdb/core";
import { applyTheme, GoalsCard, plural } from "@iytdb/ui";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { NowWatching } from "./NowWatching";

const store = new IndexedDBStore();

function openDashboard(path = "/") {
  void chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html#${path}`) });
  window.close();
}

function openVideo(videoId: string, positionSec?: number) {
  void chrome.tabs.create({ url: videoUrl(videoId, positionSec) });
  window.close();
}

function Popup() {
  const [data, setData] = useState<Snapshot | null>(null);
  useEffect(() => {
    applyTheme();
    void loadSnapshot(store).then(setData);
  }, []);
  if (!data) return <div className="popup empty">Loading…</div>;

  const now = Date.now();
  // Watch time follows the playback position, like the dashboard.
  const stats = withPositionTime(data);
  const s = summary(stats, now);
  const today = channelStats(stats, { from: startOfDay(now) }).slice(0, 3);
  const resume = continueWatching(data.progress, data.settings.minResumeSec, 3);
  const videos = new Map(data.videos.map((v) => [v.id, v]));

  return (
    <div className="popup">
      <header className="row" style={{ justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 8 }}>
          <img src="icons/icon-32.png" width={22} height={22} alt="" />
          <strong>iYTDB</strong>
        </div>
        <button type="button" className="btn small" onClick={() => openDashboard()}>
          Open dashboard
        </button>
      </header>

      <NowWatching data={data} openDashboard={openDashboard} />

      <div className="popup-tiles">
        <div>
          <span className="label">Today</span>
          <strong className="num">{formatDuration(s.todaySec)}</strong>
        </div>
        <div>
          <span className="label">This week</span>
          <strong className="num">{formatDuration(s.weekSec)}</strong>
        </div>
        <div>
          <span className="label">Streak</span>
          <strong className="num">{plural(s.streaks.current, "day")}</strong>
        </div>
      </div>

      <GoalsCard data={data} compact />

      {today.length > 0 && (
        <section>
          <h3>Today's creators</h3>
          <ul className="list">
            {today.map((c) => (
              <li key={c.channelId}>
                <button type="button" className="link-row" onClick={() => openDashboard(`/creators/${encodeURIComponent(c.channelId)}`)}>
                  <span className="ellipsis">{c.name}</span>
                  <span className="muted num">{formatDuration(c.watchedSec)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {resume.length > 0 && (
        <section>
          <h3>Continue watching</h3>
          <ul className="list">
            {resume.map((p) => (
              <li key={p.videoId}>
                <button type="button" className="link-row" onClick={() => openVideo(p.videoId, p.positionSec)}>
                  <span className="ellipsis">{videos.get(p.videoId)?.title ?? p.videoId}</span>
                  <span className="muted num">▶ {formatTimestamp(p.positionSec)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.sessions.length === 0 && <p className="muted">Nothing tracked yet — play a video on YouTube to get started.</p>}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Popup />);
