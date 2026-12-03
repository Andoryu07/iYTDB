import { formatDuration, toDayKey, type DiaryEntry, type WatchSession } from "@iytdb/core";
import { useEffect, useMemo, useRef } from "react";

/** Minutes watched for shading levels 1–4. */
const LEVELS = [1, 30, 60, 120];

function level(minutes: number): number {
  let l = 0;
  LEVELS.forEach((t, i) => {
    if (minutes >= t) l = i + 1;
  });
  return l;
}

interface Day {
  key: string;
  date: Date;
  inRange: boolean;
  future: boolean;
  seconds: number;
  logged: number;
}

/**
 * One square per day, weeks as columns (Mon–Sun), shaded by watch time
 * (single hue, light → strong). Shows a calendar year, or the last 12 months.
 */
export function ActivityCalendar({ sessions, diary, year }: { sessions: WatchSession[]; diary: DiaryEntry[]; year?: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const { weeks, months, activeDays, totalSec } = useMemo(() => {
    const seconds = new Map<string, number>();
    for (const s of sessions) seconds.set(toDayKey(s.startedAt), (seconds.get(toDayKey(s.startedAt)) ?? 0) + s.watchedSec);
    const logged = new Map<string, number>();
    for (const e of diary) logged.set(e.watchedOn, (logged.get(e.watchedOn) ?? 0) + 1);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = year ? new Date(Number(year), 0, 1) : new Date(today.getFullYear(), today.getMonth() - 11, 1);
    const end = year ? new Date(Number(year), 11, 31) : today;
    const first = new Date(start);
    first.setDate(first.getDate() - ((first.getDay() + 6) % 7));

    const weeks: Day[][] = [];
    const months: { col: number; label: string }[] = [];
    let activeDays = 0;
    let totalSec = 0;
    for (const d = new Date(first); d <= end; d.setDate(d.getDate() + 7)) {
      const col: Day[] = [];
      for (let i = 0; i < 7; i++) {
        const date = new Date(d);
        date.setDate(date.getDate() + i);
        const key = toDayKey(date.getTime());
        const inRange = date >= start && date <= end;
        const day: Day = { key, date, inRange, future: date > today, seconds: seconds.get(key) ?? 0, logged: logged.get(key) ?? 0 };
        if (inRange && (day.seconds > 0 || day.logged > 0)) {
          activeDays++;
          totalSec += day.seconds;
        }
        if (inRange && date.getDate() === 1) months.push({ col: weeks.length, label: date.toLocaleDateString(undefined, { month: "short" }) });
        col.push(day);
      }
      weeks.push(col);
    }
    return { weeks, months, activeDays, totalSec };
  }, [sessions, diary, year]);

  // On phones, show the most recent weeks first.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);

  const cell = (d: Day) => {
    if (!d.inRange) return <i key={d.key} className="ac-cell out" />;
    const lvl = d.seconds > 0 || d.logged > 0 ? Math.max(1, level(d.seconds / 60)) : 0;
    const label = d.date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const what = [d.logged ? `${d.logged} logged` : "", d.seconds ? `${formatDuration(d.seconds)} watched` : ""].filter(Boolean).join(" · ") || "Nothing watched";
    return <i key={d.key} className={`ac-cell l${lvl}${d.future ? " future" : ""}`} title={`${label}: ${what}`} />;
  };

  return (
    <section className="card activity" aria-label="Watch activity">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h2>Activity {year ? `in ${year}` : "· last 12 months"}</h2>
        <span className="muted small">
          {activeDays} active {activeDays === 1 ? "day" : "days"}
          {totalSec ? ` · ${formatDuration(totalSec)}` : ""}
        </span>
      </div>
      <div className="ac-scroll" ref={scroller}>
        <div className="ac-grid" style={{ ["--weeks" as string]: weeks.length }}>
          <div className="ac-months">
            {months.map((m) => (
              <span key={`${m.col}-${m.label}`} style={{ gridColumn: m.col + 1 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="ac-days" aria-hidden>
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>
          <div className="ac-weeks">
            {weeks.map((w) => (
              <div key={w[0]!.key} className="ac-week">
                {w.map(cell)}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ac-legend" aria-hidden>
        <span>Less</span>
        <i className="ac-cell l0" />
        <i className="ac-cell l1" />
        <i className="ac-cell l2" />
        <i className="ac-cell l3" />
        <i className="ac-cell l4" />
        <span>More</span>
      </div>
    </section>
  );
}
