import "@iytdb/ui/styles.css";
import { IndexedDBStore } from "@iytdb/core";
import type { SyncConfig } from "@iytdb/core";
import { Dashboard, type SyncStorage } from "@iytdb/ui";
import { createRoot } from "react-dom/client";
import { PendingImport } from "./PendingImport";

const store = new IndexedDBStore();

/** Sync settings live in extension storage so the background can sync on its own. */
const syncStorage: SyncStorage = {
  load: async () => ((await chrome.storage.local.get("syncConfig")).syncConfig as SyncConfig | undefined) ?? null,
  save: async (config) => (config ? chrome.storage.local.set({ syncConfig: config }) : chrome.storage.local.remove("syncConfig")),
};

createRoot(document.getElementById("root")!).render(
  <Dashboard
    store={store}
    logoSrc="icons/icon-48.png"
    extraRoutes={[{ path: "/import", render: () => <PendingImport /> }]}
    // Open YouTube tabs refresh their Log button, Watched tags and ring.
    onDataChanged={() => void chrome.storage.local.set({ diaryChangedAt: Date.now() })}
    syncStorage={syncStorage}
  />,
);
