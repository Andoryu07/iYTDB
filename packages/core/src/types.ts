/**
 * Core domain model for iYTDB.
 *
 * All timestamps are epoch milliseconds, all durations/positions are seconds.
 */

export type VideoKind = "video" | "short" | "live";

export interface Channel {
  /** YouTube channel id (UC...) when known, otherwise a handle such as "@creator". */
  id: string;
  name: string;
  handle?: string;
  avatarUrl?: string;
  /** Categories you gave this creator; when unset, their videos' YouTube categories are used. */
  categories?: string[];
  /** When the extension last looked up the channel page for missing details. */
  detailsCheckedAt?: number;
  firstSeenAt: number;
  updatedAt: number;
}

export interface Video {
  /** The 11 character YouTube video id. */
  id: string;
  title: string;
  channelId: string;
  durationSec: number;
  kind: VideoKind;
  thumbnailUrl?: string;
  /** YouTube's category for the video, e.g. "Gaming" or "Education". */
  category?: string;
  /** When the extension last confirmed which channel uploaded the video. */
  channelCheckedAt?: number;
  firstSeenAt: number;
  updatedAt: number;
}

/**
 * One continuous stretch of watching a single video.
 * A new session starts when a video is opened, or after a long pause.
 */
export interface WatchSession {
  id: string;
  videoId: string;
  channelId: string;
  startedAt: number;
  endedAt: number;
  /** Wall clock seconds spent with the video actually playing. */
  watchedSec: number;
  startPositionSec: number;
  endPositionSec: number;
  /** Free-form label for the device/browser that recorded the session. */
  device?: string;
  /** "log": added when the video was logged, topping the day up to its full length. */
  source?: "log";
}

/** Where the user left off in a video (Netflix-style "continue watching"). */
export interface Progress {
  videoId: string;
  positionSec: number;
  durationSec: number;
  completed: boolean;
  updatedAt: number;
}

/** Rating on a 0.5 – 5 scale in 0.5 steps, like Letterboxd. */
export type Rating = 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5;

/** A diary log: "I watched this video on this day". */
export interface DiaryEntry {
  id: string;
  videoId: string;
  /** Local calendar day the video was watched, formatted YYYY-MM-DD. */
  watchedOn: string;
  loggedAt: number;
  rewatch: boolean;
  rating?: Rating;
  liked?: boolean;
  note?: string;
  /** Your own tags, e.g. "comfort watch", "lore". */
  tags?: string[];
  /** True when created automatically by the tracker rather than by hand. */
  auto: boolean;
}

export interface Settings {
  /** Offer to resume when re-opening a partially watched video. */
  resumeEnabled: boolean;
  /** Seek automatically instead of showing a prompt. */
  autoResume: boolean;
  /** Minimum saved position before a resume point is worth remembering. */
  minResumeSec: number;
  /** Automatically add diary entries when a video is finished. */
  autoDiary: boolean;
  /** Track YouTube Shorts as well as regular videos. */
  trackShorts: boolean;
  /** When a video reaches its end, stop autoplay and open the log dialog. */
  askToLogAtEnd: boolean;
  deviceName?: string;
  /** Daily watch time budget in minutes; unset or 0 means no budget. */
  dailyLimitMin?: number;
  /** Videos to finish or log per week (Monday to Sunday); unset or 0 means no goal. */
  weeklyGoalVideos?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  resumeEnabled: true,
  autoResume: false,
  minResumeSec: 30,
  autoDiary: true,
  trackShorts: true,
  askToLogAtEnd: true,
};

/** A video saved in a list, with your note about it. */
export interface ListItem {
  videoId: string;
  note?: string;
  addedAt: number;
}

/** Your own list of videos, or the built-in "Watch later" queue. */
export interface VideoList {
  id: string;
  name: string;
  description?: string;
  items: ListItem[];
  /** Set for lists iYTDB provides, which can't be deleted. */
  builtIn?: "watch-later";
  createdAt: number;
  updatedAt: number;
}

/** A full copy of everything iYTDB stores. */
export interface Snapshot {
  channels: Channel[];
  videos: Video[];
  sessions: WatchSession[];
  progress: Progress[];
  diary: DiaryEntry[];
  lists: VideoList[];
  settings: Settings;
}
