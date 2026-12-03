import { formatTimestamp } from "@iytdb/core";

const STYLE = `
:host { all: initial; }
.toast {
  position: absolute; left: 16px; bottom: 72px; z-index: 2147483000;
  display: flex; align-items: center; gap: 10px;
  padding: 10px 12px; border-radius: 10px;
  background: rgba(17, 17, 27, 0.92); color: #fff;
  font: 500 14px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  animation: in 160ms ease-out;
}
.toast.fixed { position: fixed; }
.label { white-space: nowrap; }
.label strong { color: #fbbf24; font-variant-numeric: tabular-nums; }
button {
  font: inherit; cursor: pointer; border: 0; border-radius: 6px; padding: 6px 10px;
  background: #4338ca; color: #fff;
}
button.secondary { background: transparent; color: #c7d2fe; }
button:hover { filter: brightness(1.15); }
@keyframes in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
`;

export interface ToastAction {
  label: string;
  primary?: boolean;
  onClick(): void;
}

let activeHost: HTMLElement | null = null;

export function hideToast(): void {
  activeHost?.remove();
  activeHost = null;
}

/** Shows a small toast over the player (also visible in fullscreen). */
export function showToast(container: Element | null, html: string, actions: ToastAction[], timeoutMs = 12_000): void {
  hideToast();
  const host = document.createElement("div");
  host.setAttribute("data-iytdb", "toast");
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const toast = document.createElement("div");
  toast.className = container ? "toast" : "toast fixed";
  toast.setAttribute("role", "status");
  const label = document.createElement("span");
  label.className = "label";
  label.innerHTML = html;
  toast.append(label);
  for (const action of actions) {
    const btn = document.createElement("button");
    btn.textContent = action.label;
    if (!action.primary) btn.className = "secondary";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      hideToast();
      action.onClick();
    });
    toast.append(btn);
  }
  shadow.append(style, toast);
  (container ?? document.body).append(host);
  activeHost = host;
  const mine = host;
  setTimeout(() => {
    if (activeHost === mine) hideToast();
  }, timeoutMs);
}

export interface ResumeOptions {
  video: HTMLVideoElement;
  positionSec: number;
  auto: boolean;
  seek(positionSec: number): void;
}

/**
 * Netflix-style resume: either seek straight away and offer "Start over",
 * or ask first. Does nothing if the player already resumed by itself.
 */
export function offerResume({ video, positionSec, auto, seek }: ResumeOptions): void {
  if (Math.abs(video.currentTime - positionSec) < 15) return;
  const container = video.closest(".html5-video-player");
  const time = `<strong>${formatTimestamp(positionSec)}</strong>`;
  if (auto) {
    seek(positionSec);
    showToast(container, `Resumed at ${time}`, [{ label: "Start over", onClick: () => seek(0) }], 6000);
  } else {
    showToast(container, `Continue where you left off? ${time}`, [
      { label: "Resume", primary: true, onClick: () => seek(positionSec) },
      { label: "Dismiss", onClick: () => undefined },
    ]);
  }
}
