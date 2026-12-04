import type { Store } from "@iytdb/core";
import { useEffect, type ReactNode } from "react";
import { BookIcon, ClockIcon, GearIcon, HomeIcon, ListIcon, PlayIcon, UsersIcon } from "./components/icons";
import { Empty } from "./components/common";
import { DataProvider, useData } from "./data";
import { Continue } from "./pages/Continue";
import { Creator } from "./pages/Creator";
import { Creators } from "./pages/Creators";
import { Diary } from "./pages/Diary";
import { History } from "./pages/History";
import { ListPage } from "./pages/ListPage";
import { Lists } from "./pages/Lists";
import { LogLink } from "./pages/LogLink";
import { Overview } from "./pages/Overview";
import { Recap } from "./pages/Recap";
import { Settings } from "./pages/Settings";
import { Welcome } from "./pages/Welcome";
import { VideoPage } from "./pages/VideoPage";
import { Router, useHashPath, type Route } from "./router";
import { localSyncStorage, type SyncStorage } from "./sync-storage";
import { applyTheme } from "./theme";

export interface DashboardProps {
  store: Store;
  /** Logo shown in the sidebar. */
  logoSrc?: string;
  /** Extra content for the settings page (e.g. app specific options). */
  settingsExtra?: ReactNode;
  /** Invisible components that need data access, rendered once (e.g. background sync). */
  services?: ReactNode;
  /** Pages only one host provides (e.g. the extension's import review). */
  extraRoutes?: Route[];
  /** Called after the dashboard changes data (e.g. to refresh YouTube tabs). */
  onDataChanged?(): void;
  /** Where this device keeps its encrypted sync settings (defaults to localStorage). */
  syncStorage?: SyncStorage;
}

const NAV = [
  { to: "/", label: "Overview", icon: <HomeIcon /> },
  { to: "/continue", label: "Continue", icon: <PlayIcon /> },
  { to: "/creators", label: "Creators", icon: <UsersIcon /> },
  { to: "/history", label: "History", icon: <ClockIcon /> },
  { to: "/diary", label: "Diary", icon: <BookIcon /> },
  { to: "/lists", label: "Lists", icon: <ListIcon /> },
  { to: "/settings", label: "Settings", icon: <GearIcon /> },
];

const baseRoutes: Route[] = [
  { path: "/", render: () => <Overview /> },
  { path: "/continue", render: () => <Continue /> },
  { path: "/creators", render: () => <Creators /> },
  { path: "/creators/:id", render: ({ id }) => <Creator channelId={id!} /> },
  { path: "/history", render: () => <History /> },
  { path: "/diary", render: () => <Diary /> },
  { path: "/lists", render: () => <Lists /> },
  { path: "/recap", render: () => <Recap /> },
  { path: "/log", render: () => <LogLink /> },
  { path: "/lists/:id", render: ({ id }) => <ListPage listId={id!} /> },
  { path: "/videos/:id", render: ({ id }) => <VideoPage videoId={id!} /> },
  { path: "/welcome", render: () => <Welcome /> },
];

function Nav({ logoSrc }: { logoSrc?: string | undefined }) {
  const path = useHashPath();
  const active = (to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(`${to}/`));
  return (
    <nav className="nav" aria-label="Main">
      <div className="brand">
        {logoSrc && <img src={logoSrc} alt="" />}
        <span>iYTDB</span>
      </div>
      {NAV.map((item) => (
        <a key={item.to} href={`#${item.to}`} className={active(item.to) ? "active" : undefined} aria-current={active(item.to) ? "page" : undefined}>
          {item.icon}
          <span className="nav-label">{item.label}</span>
        </a>
      ))}
    </nav>
  );
}

function Content({ settingsExtra, extraRoutes = [], syncStorage }: { settingsExtra?: ReactNode; extraRoutes?: Route[]; syncStorage: SyncStorage }) {
  const { data, error } = useData();
  if (error) return <Empty title="Could not load your data">{error.message}</Empty>;
  if (!data) return <div className="empty">Loading…</div>;
  const routes = [...baseRoutes, ...extraRoutes, { path: "/settings", render: () => <Settings extra={settingsExtra} syncStorage={syncStorage} /> }];
  return <Router routes={routes} fallback={<Empty title="Page not found" />} />;
}

export function Dashboard({ store, logoSrc, settingsExtra, services, extraRoutes, onDataChanged, syncStorage = localSyncStorage }: DashboardProps) {
  useEffect(() => applyTheme(), []);
  return (
    <DataProvider store={store} {...(onDataChanged ? { onChange: onDataChanged } : {})}>
      {services}
      <div className="iytdb">
        <div className="shell">
          <Nav logoSrc={logoSrc} />
          <main className="main">
            <Content settingsExtra={settingsExtra} syncStorage={syncStorage} {...(extraRoutes ? { extraRoutes } : {})} />
          </main>
        </div>
      </div>
    </DataProvider>
  );
}
