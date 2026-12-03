import "@iytdb/ui/styles.css";
import { IndexedDBStore } from "@iytdb/core";
import { Dashboard } from "@iytdb/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { InstallCard } from "./InstallCard";

const store = new IndexedDBStore("iytdb");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Dashboard store={store} logoSrc="icons/icon-48.png" settingsExtra={<InstallCard />} />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("Service worker registration failed", err));
  });
}
