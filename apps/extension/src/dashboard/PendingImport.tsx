import { BulkLog, Empty, navigate } from "@iytdb/ui";
import { useEffect, useState } from "react";
import { PENDING_IMPORT_KEY, sendToBackground, type PendingImport as Pending } from "../messages";

/** Review page for videos collected from a YouTube playlist. */
export function PendingImport() {
  const [pending, setPending] = useState<Pending | null | undefined>(undefined);

  useEffect(() => {
    void chrome.storage.local.get(PENDING_IMPORT_KEY).then((stored) => setPending((stored[PENDING_IMPORT_KEY] as Pending | undefined) ?? null));
  }, []);

  const clear = () => chrome.storage.local.remove(PENDING_IMPORT_KEY);

  if (pending === undefined) return <div className="empty">Loading…</div>;
  if (!pending) {
    return (
      <div className="card">
        <Empty title="Nothing to review">
          Open a playlist on YouTube — for example your{" "}
          <a href="https://www.youtube.com/playlist?list=LL" target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>
            Liked videos
          </a>{" "}
          — and click “Add to iYTDB diary”.
        </Empty>
      </div>
    );
  }

  return (
    <BulkLog
      key={pending.createdAt}
      title={pending.source.title}
      candidates={pending.items}
      defaultLiked={pending.source.liked}
      onDiscard={() => void clear().then(() => navigate("/diary"))}
      onFinished={() => {
        void clear();
        void sendToBackground({ type: "channels:fill" }).catch(() => undefined);
        navigate("/diary");
      }}
    />
  );
}
