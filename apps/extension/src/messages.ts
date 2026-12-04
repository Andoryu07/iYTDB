import type {
  ChannelStat,
  DiaryEntry,
  ExportFile,
  HeartbeatResult,
  LogValues,
  ResumeDecision,
  Settings,
  VideoCandidate,
  VideoInfo,
  WatchSession,
} from "@iytdb/core";

/** Messages sent from the YouTube content script to the background. */
export type ContentMessage =
  | { type: "video:open"; info: VideoInfo; requestedStartSec?: number }
  | { type: "video:heartbeat"; info: VideoInfo; session: WatchSession | null; positionSec: number }
  | { type: "video:metadata"; info: VideoInfo }
  | { type: "video:context"; videoId: string; channelId?: string }
  | { type: "diary:save"; info: VideoInfo; values: LogValues; entryId?: string }
  | { type: "diary:delete"; id: string }
  | { type: "dashboard:open"; path: string }
  | { type: "import:stage"; source: ImportSource; items: VideoCandidate[] }
  | { type: "channels:fill" }
  | { type: "channel:context"; channelId?: string; handle?: string; name?: string }
  | { type: "watched:list" }
  | { type: "budget:snooze"; minutes: number }
  | { type: "video:lookup"; videoId: string }
  | { type: "lists:for-video"; videoId: string }
  | { type: "lists:set"; info: VideoInfo; listIds: string[]; note?: string; newListName?: string }
  | { type: "app:sync"; data: ExportFile };

export interface OpenVideoResponse {
  decision: ResumeDecision;
  settings: Settings;
}

/** Where a batch of videos to review came from. */
export interface ImportSource {
  title: string;
  listId: string;
  /** True for the Liked videos playlist: entries default to liked. */
  liked: boolean;
}

/** Videos waiting in the dashboard's review page, kept in extension storage. */
export interface PendingImport {
  source: ImportSource;
  items: VideoCandidate[];
  createdAt: number;
}

export const PENDING_IMPORT_KEY = "pendingImport";

/** What iYTDB knows about a video and its creator, for logging UIs. */
export interface VideoContext {
  /** Diary entries for the video, newest first. */
  entries: DiaryEntry[];
  /** Seconds of this video watched so far. */
  watchedSec: number;
  creator: ChannelStat | null;
  /** The video's channel id as stored (may differ from the page's if merged). */
  channelId: string | null;
  title: string | null;
}

/** Sent with a heartbeat once today's watch time passes the daily budget. */
export interface BudgetReminder {
  usedSec: number;
  limitSec: number;
}

/** What iYTDB knows about a creator, for their YouTube channel page. */
export interface ChannelContext {
  /** The creator as stored, if you have watched or logged anything of theirs. */
  channelId: string | null;
  name: string | null;
  /** Videos of theirs in your diary (logged or finished); unfinished ones don't count. */
  videoCount: number;
  watchedSec: number;
}

/** The lists a video can be saved to, and which of them already hold it. */
export interface ListsForVideo {
  lists: { id: string; name: string; count: number; has: boolean; builtIn: boolean }[];
  note: string;
}

export interface ResponseMap {
  "video:open": OpenVideoResponse;
  "video:heartbeat": (HeartbeatResult & { reminder?: BudgetReminder }) | null;
  "video:metadata": null;
  "video:context": VideoContext;
  "diary:save": DiaryEntry;
  "diary:delete": null;
  "dashboard:open": null;
  "import:stage": null;
  "channels:fill": null;
  "channel:context": ChannelContext;
  "watched:list": { videoIds: string[] };
  "budget:snooze": null;
  "video:lookup": { title?: string; channelName?: string; channelHandle?: string } | null;
  "lists:for-video": ListsForVideo;
  "lists:set": ListsForVideo;
  "app:sync": ExportFile;
}

export type ResponseFor<M extends ContentMessage> = ResponseMap[M["type"]];

export function sendToBackground<M extends ContentMessage>(message: M): Promise<ResponseFor<M>> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: ResponseFor<M> | { error: string }) => {
      const err = chrome.runtime.lastError;
      if (err) return reject(new Error(err.message));
      if (response && typeof response === "object" && "error" in response) return reject(new Error(response.error));
      resolve(response as ResponseFor<M>);
    });
  });
}
