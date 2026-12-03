// @vitest-environment jsdom
import { MemoryStore, type VideoCandidate } from "@iytdb/core";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { BulkLog, DataProvider, useData } from "../src";

function WhenLoaded({ children }: { children: ReactNode }) {
  return useData().data ? <>{children}</> : null;
}
import { render } from "./render";

const candidates: VideoCandidate[] = [
  { videoId: "aaaaaaaaaaa", title: "First liked", durationSec: 300, channelId: "UC1", channelName: "One", channelHandle: "@one" },
  { videoId: "bbbbbbbbbbb", title: "Second liked", durationSec: 200, channelHandle: "@two", channelName: "Two" },
  { videoId: "ccccccccccc", title: "Already logged", durationSec: 100, channelId: "UC1", channelName: "One" },
];

let cleanup: (() => void) | null = null;
afterEach(() => cleanup?.());

describe("BulkLog", () => {
  it("adds the selected videos with their metadata, skipping ones already logged", async () => {
    const store = new MemoryStore();
    await store.put("diary", { id: "d0", videoId: "ccccccccccc", watchedOn: "2024-01-01", loggedAt: 0, rewatch: false, auto: false });
    const onFinished = vi.fn();
    const r = await render(
      <DataProvider store={store}>
        <div className="iytdb">
          <WhenLoaded>
            <BulkLog title="Liked videos" candidates={candidates} defaultLiked onFinished={onFinished} onDiscard={() => undefined} />
          </WhenLoaded>
        </div>
      </DataProvider>,
    );
    cleanup = r.unmount;
    const text = r.container.textContent!;
    expect(text).toContain("3 videos from Liked videos");
    expect(text).not.toContain("Already logged"); // hidden by default
    expect(r.container.querySelectorAll(".bulk-row")).toHaveLength(2);

    // Rate the first video 4.5 stars.
    const firstRow = r.container.querySelector(".bulk-row")!;
    await act(async () => firstRow.querySelector<HTMLButtonElement>('button[aria-label="4.5 stars"]')!.click());

    const save = [...r.container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Add 2 videos"))!;
    await act(async () => {
      save.click();
      await new Promise((res) => setTimeout(res, 30));
    });

    expect(onFinished).toHaveBeenCalledWith(2);
    const diary = await store.getAll("diary");
    expect(diary).toHaveLength(3);
    const first = diary.find((e) => e.videoId === "aaaaaaaaaaa")!;
    expect(first).toMatchObject({ liked: true, rating: 4.5, auto: false, rewatch: false });
    expect(await store.get("videos", "aaaaaaaaaaa")).toMatchObject({ title: "First liked", channelId: "UC1" });
    expect(await store.get("channels", "@two")).toMatchObject({ name: "Two" });
  });
});
