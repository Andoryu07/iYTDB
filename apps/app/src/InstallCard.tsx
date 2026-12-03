import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as BeforeInstallPromptEvent;
  listeners.forEach((l) => l());
});
window.addEventListener("appinstalled", () => {
  deferred = null;
  listeners.forEach((l) => l());
});

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Settings card offering to install the app on desktop or the home screen. */
export function InstallCard() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  if (isStandalone()) return null;

  return (
    <section className="card section">
      <div className="section-head" style={{ padding: "14px 16px 0" }}>
        <h2>Install iYTDB</h2>
      </div>
      <div className="settings">
        <p className="muted" style={{ margin: 0 }}>
          Install iYTDB as an app on your computer or phone. It works offline and opens in its own window.
        </p>
        {deferred ? (
          <div>
            <button
              type="button"
              className="btn primary"
              onClick={async () => {
                await deferred?.prompt();
                deferred = null;
                force((n) => n + 1);
              }}
            >
              Install app
            </button>
          </div>
        ) : isIOS() ? (
          <p style={{ margin: 0 }}>
            On iPhone or iPad: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
          </p>
        ) : (
          <p style={{ margin: 0 }}>Use your browser's “Install app” or “Add to Home screen” menu item.</p>
        )}
      </div>
    </section>
  );
}
