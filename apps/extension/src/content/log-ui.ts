/**
 * The "Log" button and creator chip shown on YouTube watch pages, plus the
 * dialog for adding the video to the diary. Plain DOM inside a shadow root,
 * so YouTube's styles and ours never mix.
 */
import { formatDuration, ratingStars, toDayKey, type DiaryEntry, type LogValues, type Rating, type VideoInfo } from "@iytdb/core";
import { sendToBackground, type ListsForVideo, type VideoContext } from "../messages";

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; font-family: "Roboto", system-ui, -apple-system, "Segoe UI", sans-serif; }
.bar { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 0 12px; flex-wrap: nowrap; }
.floating { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; margin: 0; }
button { font: inherit; cursor: pointer; }
.pill {
  display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border-radius: 18px; border: 0;
  background: var(--pill); color: var(--text); font-size: 14px; font-weight: 500; white-space: nowrap;
}
.pill:hover { background: var(--pill-hover); }
.pill.logged { color: var(--accent-text); background: var(--accent); }
.pill.saved { box-shadow: inset 0 0 0 2px var(--accent); }
.pill .stars { color: #fbbf24; letter-spacing: 1px; }
.chip { height: 36px; padding: 0 12px; border-radius: 18px; border: 1px solid var(--border); background: transparent; color: var(--muted); font-size: 13px; white-space: nowrap; }
.chip:hover { color: var(--text); border-color: var(--muted); }
.chip strong { color: var(--text); font-weight: 600; }

.backdrop { position: fixed; inset: 0; z-index: 2147483001; background: rgba(0, 0, 0, 0.7); display: grid; place-items: center; padding: 16px; }
.dialog {
  width: min(440px, 100%); max-height: calc(100vh - 32px); overflow: auto; border-radius: 0; padding: 20px;
  border-top: 4px solid var(--accent); background: var(--surface); color: var(--text); font-size: 14px;
  display: flex; flex-direction: column; gap: 14px;
}
h2 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.video { display: flex; gap: 12px; align-items: center; }
.video img { width: 112px; aspect-ratio: 16 / 9; object-fit: cover; flex: none; background: var(--pill); }
.video .title { font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.muted { color: var(--muted); font-size: 12px; }
label.field { display: flex; flex-direction: column; gap: 4px; }
input[type="date"], input[type="text"], textarea {
  font: inherit; color: inherit; background: var(--input); border: 1px solid transparent; border-radius: 0; padding: 9px 11px; width: 100%;
}
textarea { resize: vertical; min-height: 64px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.stars-input { display: inline-flex; align-items: center; gap: 2px; }
.star { position: relative; width: 30px; height: 30px; font-size: 30px; line-height: 30px; color: var(--border); user-select: none; }
.star .fg { position: absolute; inset: 0 auto 0 0; overflow: hidden; color: #ffcc00; }
.star button { position: absolute; top: 0; bottom: 0; width: 50%; border: 0; padding: 0; background: transparent; }
.star button.l { left: 0; } .star button.r { right: 0; }
.rating-label { min-width: 32px; color: var(--muted); font-size: 12px; margin-left: 6px; }
.like { height: 36px; padding: 0 14px; border-radius: 0; border: 0; background: var(--pill); color: var(--text); font-weight: 600; }
.like[aria-pressed="true"] { color: #ff2d55; background: rgba(255, 45, 85, 0.14); }
.check { display: flex; gap: 8px; align-items: center; }
.dialog > .muted:first-of-type { margin-top: -6px; }
.history { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
.actions { display: flex; justify-content: space-between; gap: 8px; }
.actions .right { display: flex; gap: 8px; margin-left: auto; }
.btn { height: 38px; padding: 0 16px; border-radius: 0; border: 0; background: var(--pill); color: var(--text); font-weight: 600; }
.btn.primary { background: var(--accent); color: var(--accent-text); border-color: transparent; }
.btn.danger { color: #ff3b30; background: transparent; }
.error { color: #ef4444; }
`;

function palette(): string {
  const dark = document.documentElement.hasAttribute("dark") || matchMedia("(prefers-color-scheme: dark)").matches;
  return dark
    ? "--text:#f1f1f1;--muted:#aaa;--pill:rgba(255,255,255,.1);--pill-hover:rgba(255,255,255,.2);--border:rgba(255,255,255,.2);--surface:#161619;--input:#212126;--accent:#8b3dff;--accent-text:#fff;"
    : "--text:#0f0f0f;--muted:#606060;--pill:rgba(0,0,0,.05);--pill-hover:rgba(0,0,0,.1);--border:rgba(0,0,0,.15);--surface:#fff;--input:#f1eee7;--accent:#8b3dff;--accent-text:#fff;";
}

type Child = Node | string | null | undefined | false;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key === "className") el.className = String(value);
    else if (key in el && typeof value !== "string") (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child) el.append(child);
  return el;
}

/** Half-star rating input. */
function starInput(initial: Rating | undefined, onChange: (r: Rating | undefined) => void): HTMLElement {
  let value = initial;
  const label = h("span", { className: "rating-label" });
  const stars: { fg: HTMLElement }[] = [];
  const paint = (shown: number) => {
    stars.forEach((s, i) => {
      const fill = shown >= i + 1 ? 100 : shown >= i + 0.5 ? 50 : 0;
      s.fg.style.width = `${fill}%`;
    });
    label.textContent = shown ? shown.toFixed(1) : "";
  };
  const wrap = h("div", { className: "stars-input", role: "radiogroup", "aria-label": "Rating", onMouseleave: () => paint(value ?? 0) });
  for (let i = 1; i <= 5; i++) {
    const fg = h("span", { className: "fg" }, "★");
    const make = (v: number, side: string) =>
      h("button", {
        type: "button",
        className: side,
        "aria-label": v === 1 ? "1 star" : `${v} stars`,
        onMouseenter: () => paint(v),
        onClick: () => {
          value = value === v ? undefined : (v as Rating);
          onChange(value);
          paint(value ?? 0);
        },
      });
    wrap.append(h("span", { className: "star" }, "★", fg, make(i - 0.5, "l"), make(i, "r")));
    stars.push({ fg });
  }
  wrap.append(label);
  paint(value ?? 0);
  return wrap;
}

function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export interface LogDialogOptions {
  info: VideoInfo;
  context: VideoContext;
  /** Entry to edit; a new entry is created when omitted. */
  entry?: DiaryEntry;
  container: ShadowRoot;
  onSaved(entry: DiaryEntry | null): void;
  /** Offered when editing: start a new entry instead (a rewatch). */
  onLogAgain?(): void;
}

/** Opens the "Log this video" dialog. */
export function openLogDialog({ info, context, entry, container, onSaved, onLogAgain }: LogDialogOptions): void {
  const today = toDayKey(Date.now());
  const values: LogValues = {
    watchedOn: entry?.watchedOn ?? today,
    liked: entry?.liked ?? false,
    note: entry?.note ?? "",
    ...(entry?.rating ? { rating: entry.rating } : {}),
  };
  let rewatch = entry?.rewatch ?? context.entries.some((e) => e.watchedOn < values.watchedOn);

  const close = () => backdrop.remove();
  const error = h("div", { className: "error", role: "alert" });

  const dateInput = h("input", { type: "date", value: values.watchedOn, max: today, required: true, onChange: (e: Event) => (values.watchedOn = (e.target as HTMLInputElement).value) });
  const like = h("button", {
    type: "button",
    className: "like",
    "aria-pressed": String(values.liked),
    onClick: () => {
      values.liked = !values.liked;
      like.setAttribute("aria-pressed", String(values.liked));
      like.textContent = values.liked ? "♥ Liked" : "♡ Like";
    },
  }, values.liked ? "♥ Liked" : "♡ Like");
  const rewatchBox = h("input", { type: "checkbox", checked: rewatch, onChange: (e: Event) => (rewatch = (e.target as HTMLInputElement).checked) });
  const note = h("textarea", { placeholder: "What did you think?", rows: 3, onInput: (e: Event) => (values.note = (e.target as HTMLTextAreaElement).value) });
  const tagsInput = h("input", { type: "text", placeholder: "e.g. lore, comfort watch", value: (entry?.tags ?? []).join(", "), "aria-label": "Tags" });
  note.value = values.note ?? "";

  const save = async () => {
    if (!values.watchedOn) return void (error.textContent = "Pick a date.");
    try {
      const tags = tagsInput.value.split(",").map((t) => t.trim()).filter(Boolean);
      const saved = await sendToBackground({ type: "diary:save", info, values: { ...values, rewatch, tags }, ...(entry ? { entryId: entry.id } : {}) });
      close();
      onSaved(saved);
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : String(err);
    }
  };
  const remove = async () => {
    if (!entry || !confirm("Delete this diary entry?")) return;
    await sendToBackground({ type: "diary:delete", id: entry.id });
    close();
    onSaved(null);
  };

  const earlier = context.entries.filter((e) => e.id !== entry?.id);
  const creator = context.creator;

  const dialog = h(
    "form",
    {
      className: "dialog",
      onSubmit: (e: Event) => {
        e.preventDefault();
        void save();
      },
    },
    h("h2", {}, entry ? "Edit diary entry" : "Log this video"),
    h(
      "div",
      { className: "video" },
      h("img", { src: info.thumbnailUrl ?? "", alt: "" }),
      h(
        "div",
        {},
        h("div", { className: "title" }, info.title),
        h("div", { className: "muted" }, info.channelName),
        creator && h("div", { className: "muted" }, `You've watched ${creator.videoCount} ${creator.videoCount === 1 ? "video" : "videos"} from ${creator.name}`),
      ),
    ),
    h("label", { className: "field" }, h("span", { className: "muted" }, "Watched on"), dateInput),
    h("div", { className: "row" }, starInput(values.rating, (r) => (r ? (values.rating = r) : delete values.rating)), like),
    h("label", { className: "check" }, rewatchBox, "I've watched this before"),
    earlier.length > 0 &&
      h(
        "ul",
        { className: "history muted" },
        ...earlier.slice(0, 3).map((e) => h("li", {}, `Logged ${formatDay(e.watchedOn)}${e.rating ? ` · ${ratingStars(e.rating)}` : ""}${e.liked ? " · ♥" : ""}`)),
      ),
    h("label", { className: "field" }, h("span", { className: "muted" }, "Tags (comma separated)"), tagsInput),
    h("label", { className: "field" }, h("span", { className: "muted" }, "Notes"), note),
    error,
    h(
      "div",
      { className: "actions" },
      entry && h("button", { type: "button", className: "btn danger", onClick: () => void remove() }, "Delete"),
      entry &&
        onLogAgain &&
        h(
          "button",
          {
            type: "button",
            className: "btn",
            title: "Add another diary entry, e.g. for a rewatch",
            onClick: () => {
              close();
              onLogAgain();
            },
          },
          "＋ Log again",
        ),
      h("div", { className: "right" }, h("button", { type: "button", className: "btn", onClick: close }, "Cancel"), h("button", { type: "submit", className: "btn primary" }, "Save")),
    ),
  );

  const backdrop = h("div", { className: "backdrop", onClick: (e: Event) => e.target === backdrop && close() }, dialog);
  // Keep YouTube's keyboard shortcuts (k, f, m, space…) from firing while typing.
  for (const type of ["keydown", "keyup", "keypress"]) {
    backdrop.addEventListener(type, (e) => {
      if ((e as KeyboardEvent).key === "Escape") close();
      e.stopPropagation();
    });
  }
  container.append(backdrop);
  dateInput.focus();
}

export interface SaveDialogOptions {
  info: VideoInfo;
  lists: ListsForVideo;
  container: ShadowRoot;
  onSaved(result: ListsForVideo): void;
}

/** "Save to lists" dialog: Watch later and your own lists, with a note. */
export function openSaveDialog({ info, lists, container, onSaved }: SaveDialogOptions): void {
  const anySaved = lists.lists.some((l) => l.has);
  const checks = lists.lists.map((l) => {
    const box = h("input", { type: "checkbox", checked: anySaved ? l.has : l.builtIn, value: l.id });
    return { id: l.id, box, row: h("label", { className: "check" }, box, `${l.name}`, h("span", { className: "muted" }, ` · ${l.count}`)) };
  });
  const newList = h("input", { type: "text", placeholder: "Or create a new list…", "aria-label": "New list name" });
  const note = h("textarea", { rows: 2, placeholder: "Why you saved it…", "aria-label": "Note" });
  note.value = lists.note;
  const error = h("div", { className: "error", role: "alert" });
  const close = () => backdrop.remove();

  const form = h(
    "form",
    {
      className: "dialog",
      onSubmit: async (e: Event) => {
        e.preventDefault();
        try {
          const result = await sendToBackground({
            type: "lists:set",
            info,
            listIds: checks.filter((c) => c.box.checked).map((c) => c.id),
            note: note.value,
            ...(newList.value.trim() ? { newListName: newList.value } : {}),
          });
          close();
          onSaved(result);
        } catch (err) {
          error.textContent = err instanceof Error ? err.message : String(err);
        }
      },
    },
    h("h2", {}, "Save to lists"),
    h("div", { className: "muted" }, info.title),
    ...checks.map((c) => c.row),
    newList,
    h("label", { className: "field" }, h("span", { className: "muted" }, "Note"), note),
    error,
    h(
      "div",
      { className: "actions" },
      h("div", { className: "right" }, h("button", { type: "button", className: "btn", onClick: close }, "Cancel"), h("button", { type: "submit", className: "btn primary" }, "Save")),
    ),
  );
  const backdrop = h("div", { className: "backdrop", onClick: (e: Event) => e.target === backdrop && close() }, form);
  for (const type of ["keydown", "keyup", "keypress"]) {
    backdrop.addEventListener(type, (e) => {
      if ((e as KeyboardEvent).key === "Escape") close();
      e.stopPropagation();
    });
  }
  container.append(backdrop);
}

/** A shadow root on the page for showing the dialogs outside the Log bar (e.g. from a ⋮ menu). */
export function createDialogHost(): ShadowRoot {
  const host = document.createElement("div");
  host.setAttribute("data-iytdb", "dialog-host");
  host.style.cssText = palette();
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  shadow.append(style);
  document.body.append(host);
  return shadow;
}

/** Where to put the bar: right after the Subscribe button, so it lines up with it. */
const AFTER = ["ytd-watch-metadata #owner #subscribe-button", "ytd-watch-metadata #owner ytd-subscribe-button-renderer", "#owner #subscribe-button"];
/** Fallbacks: just before these elements. */
const BEFORE = ["ytd-watch-metadata #top-row #actions", "ytd-watch-metadata #actions", "ytm-slim-video-action-bar-renderer"];

/** Mounts the Log button and creator chip for the video being watched. */
export class LogBar {
  private host = document.createElement("div");
  private shadow: ShadowRoot;
  private bar: HTMLElement;
  private context: VideoContext | null = null;
  private lists: ListsForVideo | null = null;
  private timer: ReturnType<typeof setInterval>;

  constructor(private info: VideoInfo) {
    this.host.setAttribute("data-iytdb", "log-bar");
    this.shadow = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    this.bar = h("div", { className: "bar" });
    this.shadow.append(style, this.bar);
    this.place();
    // YouTube re-renders the watch page; put the bar back if it gets removed.
    this.timer = setInterval(() => this.place(), 2000);
    void this.refresh();
    // Stay current when the video is logged elsewhere (popup, dashboard, another tab).
    chrome.storage.onChanged.addListener(this.onStorage);
  }

  private readonly onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "local" && changes.diaryChangedAt) void this.refresh();
  };

  destroy(): void {
    clearInterval(this.timer);
    chrome.storage.onChanged.removeListener(this.onStorage);
    this.host.remove();
  }

  /** Opens the dialog (used by the keyboard shortcut and the popup). */
  /** Opens the dialog: edits the latest diary entry if there is one, or adds a new one. */
  async open(asNew = false): Promise<void> {
    // Always start from the current diary (the video may have been logged automatically meanwhile).
    await this.refresh();
    if (!this.context) return;
    const latest = asNew ? undefined : this.context.entries[0];
    openLogDialog({
      info: this.info,
      context: this.context,
      ...(latest ? { entry: latest, onLogAgain: () => void this.open(true) } : {}),
      container: this.shadow,
      onSaved: () => void this.refresh(),
    });
  }

  /** Opens the "Save to lists" dialog with the current lists. */
  async openSave(): Promise<void> {
    await this.refresh();
    if (!this.lists) return;
    openSaveDialog({
      info: this.info,
      lists: this.lists,
      container: this.shadow,
      onSaved: (result) => {
        this.lists = result;
        this.render();
      },
    });
  }

  private place(): void {
    this.host.style.cssText = `${palette()}display:flex;align-items:center;align-self:center;flex:none;`;
    const after = AFTER.map((sel) => document.querySelector(sel)).find(Boolean);
    const before = BEFORE.map((sel) => document.querySelector(sel)).find(Boolean);
    if (after?.parentElement) {
      this.bar.classList.remove("floating");
      if (this.host.previousElementSibling !== after) after.after(this.host);
    } else if (before?.parentElement) {
      this.bar.classList.remove("floating");
      if (this.host.nextElementSibling !== before) before.parentElement.insertBefore(this.host, before);
    } else if (!this.host.isConnected || this.host.parentElement !== document.body) {
      this.bar.classList.add("floating");
      document.body.append(this.host);
    }
  }

  private async refresh(): Promise<void> {
    try {
      [this.context, this.lists] = await Promise.all([
        sendToBackground({ type: "video:context", videoId: this.info.videoId, channelId: this.info.channelId }),
        sendToBackground({ type: "lists:for-video", videoId: this.info.videoId }),
      ]);
    } catch {
      return;
    }
    this.render();
  }

  private render(): void {
    const ctx = this.context;
    if (!ctx) return;
    // Logged on any day counts: the video is in your diary.
    const latest = ctx.entries[0];
    const button = h(
      "button",
      {
        type: "button",
        className: latest ? "pill logged" : "pill",
        title: latest ? `In your iYTDB diary (${formatDay(latest.watchedOn)}). Click to edit or log again.` : "Add this video to your iYTDB diary",
        onClick: () => void this.open(),
      },
      latest ? "✓ Logged" : "＋ Log",
      latest?.rating ? h("span", { className: "stars" }, ratingStars(latest.rating)) : null,
    );
    const creator = ctx.creator;
    const chip =
      creator &&
      h(
        "button",
        {
          type: "button",
          className: "chip",
          title: `${formatDuration(creator.watchedSec)} watched · open in iYTDB`,
          onClick: () => void sendToBackground({ type: "dashboard:open", path: `/creators/${encodeURIComponent(creator.channelId)}` }),
        },
        h("strong", {}, String(creator.videoCount)),
        " watched from this creator",
      );
    const saved = this.lists?.lists.filter((l) => l.has) ?? [];
    const save = h(
      "button",
      {
        type: "button",
        className: saved.length ? "pill saved" : "pill",
        title: saved.length ? `In ${saved.map((l) => l.name).join(", ")}` : "Save to Watch later or one of your lists",
        onClick: () => void this.openSave(),
      },
      saved.length ? `✓ Saved` : "☆ Save",
    );
    this.bar.replaceChildren(button, save, ...(chip ? [chip] : []));
  }
}
