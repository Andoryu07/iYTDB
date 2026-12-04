import { describe, expect, it } from "vitest";
import { DecryptError } from "../src/crypto";
import { SYNC_DESCRIPTION, SYNC_FILE, syncWithGist, SyncError } from "../src/gist-sync";
import { MemoryStore } from "../src/storage/memory";

/** A tiny stand-in for the GitHub gists API. */
function fakeGitHub(token = "good-token") {
  const gists = new Map<string, { id: string; description: string; public: boolean; files: Record<string, { content: string }> }>();
  let n = 0;
  const seen: string[] = [];
  const fetchFn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    seen.push(`${method} ${url.pathname}`);
    const headers = init.headers as Record<string, string>;
    if (headers.Authorization !== `Bearer ${token}`) return new Response("{}", { status: 401 });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.pathname === "/gists" && method === "GET") return json([...gists.values()].map((g) => ({ ...g, files: { [SYNC_FILE]: {} } })));
    if (url.pathname === "/gists" && method === "POST") {
      const body = JSON.parse(String(init.body));
      const g = { id: `g${++n}`, description: body.description, public: body.public, files: body.files };
      gists.set(g.id, g);
      return json(g, 201);
    }
    const id = url.pathname.split("/")[2]!;
    const g = gists.get(id);
    if (!g) return json({}, 404);
    if (method === "PATCH") {
      const body = JSON.parse(String(init.body));
      g.files = { ...g.files, ...body.files };
      return json(g);
    }
    return json(g);
  }) as typeof fetch;
  return { fetchFn, gists, seen };
}

async function deviceWith(videoId: string, title: string) {
  const store = new MemoryStore();
  await store.put("channels", { id: "UC1", name: "Creator", firstSeenAt: 1, updatedAt: 1 });
  await store.put("videos", { id: videoId, title, channelId: "UC1", durationSec: 100, kind: "video", firstSeenAt: 1, updatedAt: 1 });
  await store.put("diary", { id: `d-${videoId}`, videoId, watchedOn: "2026-12-01", loggedAt: 1, rewatch: false, auto: false });
  return store;
}

describe("encrypted gist sync", () => {
  it("syncs two devices through one private, encrypted gist", async () => {
    const gh = fakeGitHub();
    const laptop = await deviceWith("laptopvideo", "Watched on the laptop");
    const phone = await deviceWith("phonevideo1", "Watched on the phone");
    const config = { token: "good-token", passphrase: "shared secret phrase" };

    const first = await syncWithGist(laptop, config, gh.fetchFn, 1000);
    expect(first).toMatchObject({ merged: false, videos: 1 });
    const gist = gh.gists.get(first.gistId)!;
    expect(gist).toMatchObject({ public: false, description: SYNC_DESCRIPTION });
    expect(gist.files[SYNC_FILE]!.content).not.toContain("Watched on the laptop");

    // The phone has no gist id yet: it finds the laptop's gist and merges.
    const second = await syncWithGist(phone, config, gh.fetchFn, 2000);
    expect(second).toMatchObject({ gistId: first.gistId, merged: true, videos: 2, diaryEntries: 2 });
    expect(gh.gists.size).toBe(1);

    const third = await syncWithGist(laptop, { ...config, gistId: first.gistId }, gh.fetchFn, 3000);
    expect(third.videos).toBe(2);
    expect((await laptop.get("videos", "phonevideo1"))!.title).toBe("Watched on the phone");
  });

  it("refuses wrong passphrases and bad tokens without touching local data", async () => {
    const gh = fakeGitHub();
    const a = await deviceWith("aaaaaaaaaaa", "A");
    const { gistId } = await syncWithGist(a, { token: "good-token", passphrase: "right passphrase" }, gh.fetchFn);
    const b = await deviceWith("bbbbbbbbbbb", "B");
    await expect(syncWithGist(b, { token: "good-token", passphrase: "wrong passphrase", gistId }, gh.fetchFn)).rejects.toBeInstanceOf(DecryptError);
    expect(await b.getAll("videos")).toHaveLength(1);
    await expect(syncWithGist(b, { token: "bad", passphrase: "right passphrase" }, gh.fetchFn)).rejects.toBeInstanceOf(SyncError);
  });
});
