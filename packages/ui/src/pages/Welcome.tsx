import { demoSnapshot, replaceSnapshot } from "@iytdb/core";
import { useSnapshot } from "../data";
import { navigate } from "../router";

const STEPS = [
  ["Watch as usual", "Open any video on YouTube. iYTDB notices what's playing and counts only the time it actually plays — not ads, not pauses."],
  ["Pick up where you left off", "Reopen a video you didn't finish and iYTDB offers to jump back to where you stopped."],
  ["See your stats", "Total watch time, your most watched creators, when you watch, and how many of each creator's videos you've seen."],
  ["Keep a diary", "Finished videos are logged automatically. Rate them, like them and add notes, Letterboxd style."],
];

export function Welcome() {
  const { data, mutate } = useSnapshot();
  return (
    <div style={{ maxWidth: 720 }}>
      <div className="page-header">
        <div>
          <h1>Welcome to iYTDB</h1>
          <p>Your personal database of everything you watch on YouTube. Everything stays on your device.</p>
        </div>
      </div>
      <ol className="card list welcome-steps">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="row" style={{ alignItems: "flex-start" }}>
            <span className="step">{i + 1}</span>
            <div className="stack">
              <strong>{title}</strong>
              <span className="muted">{text}</span>
            </div>
          </li>
        ))}
      </ol>
      <div className="row section" style={{ gap: 8, flexWrap: "wrap" }}>
        <a className="btn primary" href="https://www.youtube.com/" target="_blank" rel="noreferrer">
          Open YouTube
        </a>
        {data.sessions.length === 0 && (
          <button
            type="button"
            className="btn"
            onClick={() => void mutate((s) => replaceSnapshot(s, { ...demoSnapshot(Date.now()), settings: data.settings })).then(() => navigate("/"))}
          >
            Explore with demo data
          </button>
        )}
        <button type="button" className="btn ghost" onClick={() => navigate("/settings")}>
          Settings
        </button>
      </div>
    </div>
  );
}
