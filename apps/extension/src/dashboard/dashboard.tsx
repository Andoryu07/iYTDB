import "@iytdb/ui/styles.css";
import { IndexedDBStore } from "@iytdb/core";
import { Dashboard } from "@iytdb/ui";
import { createRoot } from "react-dom/client";
import { PendingImport } from "./PendingImport";

const store = new IndexedDBStore();

createRoot(document.getElementById("root")!).render(
  <Dashboard store={store} logoSrc="icons/icon-48.png" extraRoutes={[{ path: "/import", render: () => <PendingImport /> }]} />,
);
