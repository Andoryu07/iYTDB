/** "Add to iYTDB diary" button on YouTube playlist pages (Liked videos, Watch later, any playlist). */
import { createId, type VideoCandidate } from "@iytdb/core";
import { sendToBackground } from "../messages";
import { CONTENT_SOURCE, isPlaylistMessage, type PlaylistRequest } from "./protocol";

const STYLE = `
:host { all: initial; }
button {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; height: 44px; padding: 0 18px; border-radius: 22px; border: 0;
  background: #4338ca; color: #fff; font: 500 14px/1 "Roboto", system-ui, sans-serif; cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
}
button:hover { filter: brightness(1.1); }
button:disabled { cursor: progress; filter: none; opacity: 0.9; }
`;

export class PlaylistButton {
  private host = document.createElement("div");
  private button: HTMLButtonElement;
  private busy = false;

  constructor(private readonly listId: string) {
    this.host.setAttribute("data-iytdb", "playlist-button");
    const shadow = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.title = "Review the videos in this playlist and add them to your iYTDB diary";
    this.button.addEventListener("click", () => void this.collect());
    shadow.append(style, this.button);
    this.reset();
    document.body.append(this.host);
  }

  destroy(): void {
    this.host.remove();
  }

  private reset(): void {
    this.button.disabled = false;
    this.button.textContent = this.listId === "LL" ? "＋ Add liked videos to iYTDB diary" : "＋ Add to iYTDB diary";
  }

  private async collect(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.button.disabled = true;
    this.button.textContent = "Collecting videos…";
    const id = createId();

    type Collected = { title: string; items: VideoCandidate[]; diagnostics?: unknown };
    const result = await new Promise<Collected | null>((resolve) => {
      const timeout = setTimeout(() => finish(null), 10 * 60_000);
      const finish = (value: Collected | null) => {
        clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        resolve(value);
      };
      const onMessage = (event: MessageEvent) => {
        if (event.source !== window || !isPlaylistMessage(event.data) || event.data.id !== id) return;
        if (event.data.type === "playlist-progress") this.button.textContent = `Collecting videos… ${event.data.count}`;
        else finish({ title: event.data.title, items: event.data.items, diagnostics: event.data.diagnostics });
      };
      window.addEventListener("message", onMessage);
      const request: PlaylistRequest = { source: CONTENT_SOURCE, type: "collect-playlist", id };
      window.postMessage(request, window.location.origin);
    });

    this.busy = false;
    if (!result || result.items.length === 0) {
      // Helps diagnose YouTube layout changes: open DevTools → Console on this page.
      console.warn("[iYTDB] no videos found on this playlist page", result?.diagnostics ?? "the page script did not answer");
      this.button.textContent = result ? "No videos found — details in the console" : "The page didn't answer — reload and try again";
      setTimeout(() => this.reset(), 5000);
      return;
    }
    this.button.textContent = `Opening review of ${result.items.length} videos…`;
    try {
      await sendToBackground({
        type: "import:stage",
        source: { title: result.title, listId: this.listId, liked: this.listId === "LL" },
        items: result.items,
      });
    } catch (err) {
      console.warn("[iYTDB] could not hand the playlist to the extension", err);
    }
    setTimeout(() => this.reset(), 3000);
  }
}

/** The playlist id when the page is a playlist page. */
export function playlistIdFromUrl(href: string): string | null {
  try {
    const url = new URL(href);
    return url.pathname === "/playlist" ? url.searchParams.get("list") : null;
  } catch {
    return null;
  }
}
