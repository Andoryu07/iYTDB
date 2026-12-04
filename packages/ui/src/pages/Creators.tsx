import { categoriesByCreator, categoryStats, channelStats, UNCATEGORIZED, formatDuration, type ChannelStat, type TimeRange } from "@iytdb/core";
import { useMemo, useState } from "react";
import { Avatar, ChannelLink, Empty } from "../components/common";
import { useSnapshot } from "../data";
import { plural, relativeTime } from "../format";

type SortKey = "time" | "videos" | "recent" | "name";
type Period = "all" | "year" | "30d";

const SORTS: Record<SortKey, { label: string; compare(a: ChannelStat, b: ChannelStat): number }> = {
  time: { label: "Watch time", compare: (a, b) => b.watchedSec - a.watchedSec },
  videos: { label: "Videos watched", compare: (a, b) => b.videoCount - a.videoCount || b.watchedSec - a.watchedSec },
  recent: { label: "Recently watched", compare: (a, b) => b.lastWatchedAt - a.lastWatchedAt },
  name: { label: "Name", compare: (a, b) => a.name.localeCompare(b.name) },
};

function rangeFor(period: Period): TimeRange {
  const now = new Date();
  if (period === "year") return { from: new Date(now.getFullYear(), 0, 1).getTime() };
  if (period === "30d") return { from: now.getTime() - 30 * 86_400_000 };
  return {};
}

export function Creators() {
  const { stats: data, channels } = useSnapshot();
  const [sort, setSort] = useState<SortKey>("time");
  const [period, setPeriod] = useState<Period>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  const categories = useMemo(() => categoriesByCreator(data), [data]);
  const categoryNames = useMemo(() => categoryStats(data).map((c) => c.category), [data]);
  const stats = useMemo(() => channelStats(data, rangeFor(period)), [data, period]);
  const total = stats.reduce((sum, s) => sum + s.watchedSec, 0) || 1;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stats
      .filter((s) => !q || s.name.toLowerCase().includes(q) || (channels.get(s.channelId)?.handle ?? "").toLowerCase().includes(q))
      .filter((s) => {
        if (!category) return true;
        const cats = categories.get(s.channelId) ?? [];
        return category === UNCATEGORIZED ? cats.length === 0 : cats.includes(category);
      })
      .sort(SORTS[sort].compare);
  }, [stats, sort, query, channels, category, categories]);
  const rank = new Map(stats.map((s, i) => [s.channelId, i + 1]));

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Creators</h1>
          <p>{plural(stats.length, "creator")} watched</p>
        </div>
      </div>
      {categoryNames.length > 1 && (
        <div className="chips" role="group" aria-label="Category" style={{ marginBottom: 12 }}>
          <button type="button" className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
            All
          </button>
          {categoryNames.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="toolbar">
        <input className="input" type="search" placeholder="Search creators" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search creators" />
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort by">
          {Object.entries(SORTS).map(([key, s]) => (
            <option key={key} value={key}>
              Sort: {s.label}
            </option>
          ))}
        </select>
        <div className="segmented" role="group" aria-label="Period">
          {(
            [
              ["all", "All time"],
              ["year", "This year"],
              ["30d", "30 days"],
            ] as [Period, string][]
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        {visible.length === 0 ? (
          <Empty title="No creators here">Try another period or search.</Empty>
        ) : (
          <ul className="list">
            {visible.map((s) => {
              const channel = channels.get(s.channelId);
              return (
                <li key={s.channelId}>
                  <ChannelLink channelId={s.channelId} className="row creator-row">
                    <span className="muted num rank">{rank.get(s.channelId)}</span>
                    <Avatar channelId={s.channelId} {...(channel ? { channel } : {})} />
                    <div className="stack" style={{ flex: 1 }}>
                      <span className="ellipsis" style={{ fontWeight: 600 }}>
                        {s.name}
                      </span>
                      <span className="muted small">
                        {plural(s.videoCount, "video")} watched{s.startedCount > s.videoCount ? ` · ${s.startedCount - s.videoCount} started` : ""} · {relativeTime(s.lastWatchedAt)}
                      </span>
                      <div className="share" aria-hidden>
                        <span style={{ width: `${(s.watchedSec / total) * 100}%` }} />
                      </div>
                    </div>
                    <div className="stack" style={{ alignItems: "end", flex: "none" }}>
                      <strong className="num">{formatDuration(s.watchedSec)}</strong>
                      <span className="muted small num">{((s.watchedSec / total) * 100).toFixed(1)}%</span>
                    </div>
                  </ChannelLink>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
