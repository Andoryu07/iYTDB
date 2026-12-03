import type { Progress, Settings } from "./types";

/** Seconds rewound when resuming so the viewer gets a little context back. */
export const RESUME_REWIND_SEC = 3;
/** Seconds before the end at which a video counts as finished (end screens, outros). */
export const END_MARGIN_SEC = 20;

/**
 * Whether a position counts as having finished the video.
 * Short videos (Shorts) need 95% watched; longer ones are also finished once
 * only the end screen remains.
 */
export function isCompleted(positionSec: number, durationSec: number): boolean {
  if (!(durationSec > 0)) return false;
  if (positionSec >= durationSec * 0.95) return true;
  return durationSec >= 120 && durationSec - positionSec <= END_MARGIN_SEC;
}

export function progressFraction(p: Pick<Progress, "positionSec" | "durationSec" | "completed">): number {
  if (p.completed) return 1;
  if (!(p.durationSec > 0)) return 0;
  return Math.min(1, Math.max(0, p.positionSec / p.durationSec));
}

export function makeProgress(videoId: string, positionSec: number, durationSec: number, at: number): Progress {
  return {
    videoId,
    positionSec: Math.max(0, Math.floor(positionSec)),
    durationSec: Math.max(0, Math.round(durationSec)),
    completed: isCompleted(positionSec, durationSec),
    updatedAt: at,
  };
}

export interface ResumeDecision {
  resume: boolean;
  /** Where to seek to when resuming. */
  positionSec: number;
}

/**
 * Decides whether to offer resuming a video when it is opened.
 * An explicit start time in the link (?t=) always wins.
 */
export function resumeDecision(
  progress: Progress | undefined,
  settings: Pick<Settings, "resumeEnabled" | "minResumeSec">,
  requestedStartSec?: number,
): ResumeDecision {
  const no = { resume: false, positionSec: 0 };
  if (!settings.resumeEnabled || !progress || progress.completed) return no;
  if (requestedStartSec !== undefined && requestedStartSec > 0) return no;
  if (progress.positionSec < settings.minResumeSec) return no;
  if (isCompleted(progress.positionSec, progress.durationSec)) return no;
  return { resume: true, positionSec: Math.max(0, progress.positionSec - RESUME_REWIND_SEC) };
}

/**
 * Videos to show under "Continue watching": unfinished, past the minimum
 * position, most recently watched first.
 */
export function continueWatching(progress: Iterable<Progress>, minResumeSec = 30, limit = 20): Progress[] {
  return [...progress]
    .filter((p) => !p.completed && p.positionSec >= minResumeSec)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}
