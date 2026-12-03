import "@iytdb/ui/styles.css";
import { IndexedDBStore } from "@iytdb/core";
import { Dashboard } from "@iytdb/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const store = new IndexedDBStore("iytdb");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Dashboard store={store} logoSrc="icons/icon-48.png" />
  </StrictMode>,
);
