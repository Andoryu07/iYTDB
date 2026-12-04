import { formatDuration, goalProgress, type Snapshot } from "@iytdb/core";
import { plural } from "../format";

/** Progress against the daily time budget and weekly goal (nothing when neither is set). */
export function GoalsCard({ data, compact = false }: { data: Snapshot; compact?: boolean }) {
  const { budget, weekly } = goalProgress(data, data.settings, Date.now());
  if (!budget && !weekly) return null;
  return (
    <section className={compact ? "goals compact" : "card goals"} aria-label="Goals">
      {budget && (
        <div className={budget.over ? "goal over" : "goal"}>
          <div className="goal-head">
            <span className="goal-label">Today's budget</span>
            <span className="num">
              {formatDuration(budget.usedSec)} <span className="muted">of {formatDuration(budget.limitSec)}</span>
            </span>
          </div>
          <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(budget.fraction * 100)}>
            <span style={{ width: `${budget.fraction * 100}%` }} />
          </div>
          {!compact && (
            <span className="muted small">
              {budget.over ? "You've reached today's budget. Time for something else?" : `${formatDuration(budget.limitSec - budget.usedSec)} left today`}
            </span>
          )}
        </div>
      )}
      {weekly && (
        <div className={weekly.reached ? "goal reached" : "goal"}>
          <div className="goal-head">
            <span className="goal-label">This week's goal</span>
            <span className="num">
              {weekly.done} <span className="muted">of {plural(weekly.goal, "video")}</span>
            </span>
          </div>
          <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(weekly.fraction * 100)}>
            <span style={{ width: `${weekly.fraction * 100}%` }} />
          </div>
          {!compact && <span className="muted small">{weekly.reached ? "Goal reached — nice!" : `${plural(weekly.goal - weekly.done, "more video")} to log this week`}</span>}
        </div>
      )}
    </section>
  );
}
