import { addDays, dailyTotals, formatDuration, hourOfDayTotals, toDayKey, type WatchSession } from "@iytdb/core";
import { useMemo, useState } from "react";
import { formatDay } from "../format";
import { BarChart, durationTicks } from "./BarChart";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

/** Daily watch time with a range picker above the chart. */
export function DailyChart({ sessions, title = "Watch time per day" }: { sessions: WatchSession[]; title?: string }) {
  const [days, setDays] = useState(30);
  const bars = useMemo(() => {
    const today = toDayKey(Date.now());
    return dailyTotals(sessions, addDays(today, -(days - 1)), today).map((d) => ({
      key: d.day,
      label: formatDay(d.day, days <= 7 ? { weekday: "short" } : { day: "numeric", month: "short" }),
      title: formatDay(d.day, { weekday: "long", day: "numeric", month: "long" }),
      value: d.watchedSec,
    }));
  }, [sessions, days]);
  const total = bars.reduce((sum, b) => sum + b.value, 0);

  return (
    <section className="card chart-card">
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          <span className="muted small">
            {formatDuration(total)} in the last {days} days
          </span>
        </div>
        <div className="segmented" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button key={r.days} type="button" aria-pressed={days === r.days} onClick={() => setDays(r.days)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <BarChart bars={bars} name={title} formatValue={formatDuration} ticks={durationTicks} />
    </section>
  );
}

/** When during the day videos get watched. */
export function HourChart({ sessions }: { sessions: WatchSession[] }) {
  const bars = useMemo(
    () =>
      hourOfDayTotals(sessions).map((value, hour) => ({
        key: String(hour),
        label: String(hour).padStart(2, "0"),
        title: `${String(hour).padStart(2, "0")}:00 – ${String(hour).padStart(2, "0")}:59`,
        value,
      })),
    [sessions],
  );
  return (
    <section className="card chart-card">
      <div className="section-head">
        <div>
          <h2>When you watch</h2>
          <span className="muted small">Total watch time by hour of the day</span>
        </div>
      </div>
      <BarChart bars={bars} name="Watch time by hour of day" formatValue={formatDuration} ticks={durationTicks} height={170} labelEvery={3} />
    </section>
  );
}
