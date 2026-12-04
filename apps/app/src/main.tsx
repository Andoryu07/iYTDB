import "@iytdb/ui/styles.css";
import { IndexedDBStore } from "@iytdb/core";
import { Dashboard } from "@iytdb/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppTrackingCard, AppTrackingService } from "./AppTracking";
import { GistAutoSync } from "./GistAutoSync";
import { InstallCard } from "./InstallCard";
import { AutoSync, SyncCard } from "./SyncCard";

const store = new IndexedDBStore("iytdb");

// Shared to the installed app (Web Share Target): open the log page for that link.
{
  const params = new URLSearchParams(window.location.search);
  const shared = params.get("url") || params.get("text") || params.get("title");
  if (shared) window.history.replaceState(null, "", `${window.location.pathname}#/log?u=${encodeURIComponent(shared)}`);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Dashboard
      store={store}
      logoSrc="icons/icon-48.png"
      services={
        <>
          <AutoSync />
          <GistAutoSync />
          <AppTrackingService />
        </>
      }
      settingsExtra={
        <>
          <AppTrackingCard />
          <SyncCard />
          <InstallCard />
        </>
      }
    />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("Service worker registration failed", err));
  });
}
