export type TargetBrowser = "chrome" | "firefox";

const YOUTUBE_MATCHES = ["https://www.youtube.com/*", "https://m.youtube.com/*"];

/** Where the iYTDB app is hosted; the extension syncs with these pages. */
export const APP_MATCHES = ["https://andoryu07.github.io/iYTDB/*"];
/** Local development servers of the app (only in development builds). */
export const DEV_APP_MATCHES = ["http://localhost/*", "http://127.0.0.1/*"];

export interface ManifestOptions {
  /** Also sync with the app running on localhost. */
  devApp?: boolean;
}

/** Builds the Manifest V3 file for the given browser. */
export function buildManifest(browser: TargetBrowser, version: string, options: ManifestOptions = {}): Record<string, unknown> {
  const appMatches = options.devApp ? [...APP_MATCHES, ...DEV_APP_MATCHES] : APP_MATCHES;
  const icons = { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" };
  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: "iYTDB",
    short_name: "iYTDB",
    version,
    description: "iYTDB, the Internet YouTube Database: time watched, your creators, resume points and a diary of the videos you watch.",
    icons,
    action: { default_title: "iYTDB", default_popup: "popup.html", default_icon: icons },
    options_ui: { page: "dashboard.html#/settings", open_in_tab: true },
    permissions: ["storage", "unlimitedStorage", "alarms"],
    host_permissions: YOUTUBE_MATCHES,
    content_scripts: [
      {
        matches: YOUTUBE_MATCHES,
        js: ["bridge.js"],
        run_at: "document_start",
        world: "MAIN",
      },
      {
        matches: YOUTUBE_MATCHES,
        js: ["content.js"],
        run_at: "document_idle",
      },
      {
        matches: appMatches,
        js: ["app-bridge.js"],
        run_at: "document_start",
      },
    ],
  };

  if (browser === "chrome") {
    manifest.background = { service_worker: "background.js" };
  } else {
    manifest.background = { scripts: ["background.js"] };
    manifest.browser_specific_settings = {
      gecko: { id: "iytdb@andoryu07.github.io", strict_min_version: "128.0" },
      gecko_android: { strict_min_version: "128.0" },
    };
  }
  return manifest;
}
