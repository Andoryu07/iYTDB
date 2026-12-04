// @vitest-environment jsdom
import { demoSnapshot, MemoryStore, replaceSnapshot } from "@iytdb/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Dashboard } from "../src";
import { goTo, render } from "./render";

let cleanup: (() => void) | null = null;

async function mount(withData: boolean) {
  const store = new MemoryStore();
  if (withData) await replaceSnapshot(store, demoSnapshot(Date.now()));
  const r = await render(<Dashboard store={store} />);
  cleanup = r.unmount;
  return { ...r, store };
}

beforeEach(() => {
  window.location.hash = "/";
});
afterEach(() => cleanup?.());

describe("Dashboard overview", () => {
  it("shows an empty state without data", async () => {
    const { container } = await mount(false);
    expect(container.textContent).toContain("Nothing watched yet");
  });

  it("shows stats, top creators and recent diary entries", async () => {
    const { container } = await mount(true);
    const text = container.textContent!;
    expect(text).toContain("All time");
    expect(text).toContain("Top creators");
    expect(text).toContain("Pixel Kitchen");
    expect(text).toContain("Recently logged");
  });

  it("shows a not found page for unknown routes", async () => {
    const { container } = await mount(true);
    await goTo("/nope");
    expect(container.textContent).toContain("Page not found");
  });
});

describe("charts", () => {
  it("renders daily and hourly charts with a table view", async () => {
    const { container } = await mount(true);
    expect(container.textContent).toContain("Watch time per day");
    expect(container.textContent).toContain("When you watch");
    expect(container.querySelectorAll(".chart path.bar").length).toBeGreaterThan(10);
    const toggle = [...container.querySelectorAll("button")].find((b) => b.textContent === "Show table")!;
    const { act } = await import("react");
    await act(async () => toggle.click());
    expect(container.querySelector(".chart-table table")).not.toBeNull();
  });
});

describe("durationTicks", () => {
  it("uses round time steps", async () => {
    const { durationTicks } = await import("../src/components/BarChart");
    expect(durationTicks(2500)).toEqual([0, 900, 1800, 2700]);
    expect(durationTicks(7000)).toEqual([0, 3600, 7200]);
    expect(durationTicks(0)).toEqual([0, 60]);
  });
});

describe("creators", () => {
  it("lists creators ranked by watch time and opens a creator", async () => {
    const { container } = await mount(true);
    await goTo("/creators");
    const rows = [...container.querySelectorAll(".creator-row")];
    expect(rows.length).toBe(6);
    await goTo("/creators/demo-UC00");
    expect(container.textContent).toContain("Pixel Kitchen");
    expect(container.textContent).toContain("Videos you watched");
  });
});

describe("history and video pages", () => {
  it("groups sessions by day and opens a video", async () => {
    const { container, store } = await mount(true);
    await goTo("/history");
    const rows = container.querySelectorAll(".history-row");
    expect(rows.length).toBeGreaterThan(10);
    // One entry per video per day.
    const keys = [...container.querySelectorAll(".history-day")].flatMap((day) =>
      [...day.querySelectorAll(".history-row a.ellipsis[href^=\"#/videos/\"]")].map((a) => `${day.querySelector(".month-title")!.textContent}|${a.getAttribute("href")}`),
    );
    expect(new Set(keys).size).toBe(keys.length);
    const [session] = await store.getAll("sessions");
    await goTo(`/videos/${session!.videoId}`);
    expect(container.textContent).toContain("Watch sessions");
    expect(container.textContent).toContain("Watch");
  });

  it("forgets a resume point", async () => {
    const { container, store } = await mount(true);
    const unfinished = (await store.getAll("progress")).find((p) => !p.completed && p.positionSec > 0)!;
    await goTo(`/videos/${unfinished.videoId}`);
    const btn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Forget resume point")!;
    const { act } = await import("react");
    await act(async () => {
      btn.click();
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(await store.get("progress", unfinished.videoId)).toBeUndefined();
  });
});

describe("diary", () => {
  it("lists entries by month and edits an entry", async () => {
    const { container, store } = await mount(true);
    await goTo("/diary");
    const rows = container.querySelectorAll(".diary-row");
    expect(rows.length).toBe((await store.getAll("diary")).length);

    const { act } = await import("react");
    await act(async () => (rows[0] as HTMLElement).click());
    const dialog = container.querySelector("dialog")!;
    const fiveStars = dialog.querySelector<HTMLButtonElement>('button[aria-label="5 stars"]')!;
    const note = dialog.querySelector("textarea")!;
    await act(async () => {
      fiveStars.click();
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(note, "Loved it");
      note.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      dialog.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    const edited = (await store.getAll("diary")).find((e) => e.note === "Loved it");
    expect(edited).toMatchObject({ rating: 5, auto: false });
    expect(container.querySelector("dialog")).toBeNull();
  });
});

describe("continue watching", () => {
  it("lists unfinished videos and can mark one as watched", async () => {
    const { container, store } = await mount(true);
    await goTo("/continue");
    const buttons = [...container.querySelectorAll("button")].filter((b) => b.textContent === "Mark as watched");
    const before = buttons.length;
    expect(before).toBeGreaterThan(0);
    const { act } = await import("react");
    await act(async () => {
      buttons[0]!.click();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect([...container.querySelectorAll("button")].filter((b) => b.textContent === "Mark as watched").length).toBe(before - 1);
    expect((await store.getAll("progress")).filter((p) => p.completed).length).toBeGreaterThan(0);
  });
});

describe("settings", () => {
  it("updates tracking settings and loads demo data", async () => {
    const { container, store } = await mount(false);
    await goTo("/settings");
    const { act } = await import("react");
    const autoResume = [...container.querySelectorAll("label.setting")].find((l) => l.textContent?.includes("Resume automatically"))!;
    await act(async () => {
      autoResume.querySelector("input")!.click();
      await new Promise((r) => setTimeout(r, 10));
    });
    expect((await store.getSettings()).autoResume).toBe(true);

    const demo = [...container.querySelectorAll("button")].find((b) => b.textContent === "Try with demo data")!;
    await act(async () => {
      demo.click();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect((await store.getAll("sessions")).length).toBeGreaterThan(0);
    expect((await store.getSettings()).autoResume).toBe(true);
    expect(container.textContent).toContain("Remove demo data");
  });
});

describe("categories", () => {
  it("shows YouTube categories, lets you set your own and filters creators by them", async () => {
    const { container, store } = await mount(true);
    await goTo("/");
    expect(container.textContent).toContain("By category");
    expect(container.textContent).toContain("Howto & Style");

    await goTo("/creators/demo-UC00");
    expect(container.textContent).toContain("from YouTube");
    const { act } = await import("react");
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Add a category"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Cooking");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    expect((await store.get("channels", "demo-UC00"))!.categories).toEqual(["Howto & Style", "Cooking"]);

    await goTo("/creators");
    const chip = [...container.querySelectorAll("button.chip")].find((b) => b.textContent === "Cooking")!;
    await act(async () => chip.click());
    expect(container.querySelectorAll(".creator-row")).toHaveLength(1);
  });
});

describe("diary tags", () => {
  it("shows tags on entries and filters by tag", async () => {
    const { container, store } = await mount(true);
    const [first, second] = await store.getAll("diary");
    await store.put("diary", { ...first!, tags: ["lore"] });
    await store.put("diary", { ...second!, tags: ["lore", "horror"] });
    await goTo("/diary");
    const { act } = await import("react");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await new Promise((r) => setTimeout(r, 20));
    });
    const chip = [...container.querySelectorAll(".tag-filter button")].find((b) => b.textContent?.startsWith("#lore"))!;
    expect(chip.textContent).toContain("2");
    await act(async () => chip.click());
    expect(container.querySelectorAll(".diary-row")).toHaveLength(2);
    expect(container.textContent).toContain("#horror");
  });
});

describe("lists", () => {
  const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    const { act } = await import("react");
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("shows the watch-later queue, creates lists and saves videos with notes", async () => {
    const { container, store } = await mount(true);
    const { act } = await import("react");
    await goTo("/lists");
    expect(container.textContent).toContain("Watch later");
    expect(container.textContent).toContain("3 videos");

    await typeInto(container.querySelector<HTMLInputElement>('input[aria-label="List name"]')!, "Space stuff");
    await act(async () => {
      container.querySelector(".new-list form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    const created = (await store.getAll("lists")).find((l) => l.name === "Space stuff")!;
    expect(window.location.hash).toBe(`#/lists/${created.id}`);

    const [session] = await store.getAll("sessions");
    await goTo(`/videos/${session!.videoId}`);
    const addButton = [...container.querySelectorAll("button")].find((b) => b.textContent === "+ Add to list")!;
    await act(async () => addButton.click());
    const dialog = container.querySelector("dialog")!;
    const spaceBox = [...dialog.querySelectorAll("label")].find((l) => l.textContent?.includes("Space stuff"))!.querySelector("input")!;
    await act(async () => spaceBox.click());
    await typeInto(dialog.querySelector("textarea")!, "watch with friends");
    await act(async () => {
      dialog.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    const saved = (await store.get("lists", created.id))!;
    expect(saved.items).toEqual([expect.objectContaining({ videoId: session!.videoId, note: "watch with friends" })]);
    expect((await store.get("lists", "watch-later"))!.items.some((i) => i.videoId === session!.videoId)).toBe(true);

    await goTo(`/lists/${created.id}`);
    expect(container.querySelectorAll(".list-item")).toHaveLength(1);
  });
});

describe("recap", () => {
  it("shows a monthly recap and a year in review", async () => {
    const { container } = await mount(true);
    await goTo("/recap");
    expect(container.querySelector(".recap-big")?.textContent).toMatch(/\d/);
    expect(container.textContent).toContain("Top creators");
    const year = String(new Date().getFullYear());
    await goTo(`/recap?p=${year}`);
    expect(container.textContent).toContain(`${year} in review`);
    expect(container.textContent).toContain("Biggest month");
  });
});

describe("encrypted sync settings", () => {
  it("turns sync on with a token and passphrase and keeps them out of the store", async () => {
    const calls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = new URL(String(input));
      calls.push(`${init.method ?? "GET"} ${url.pathname}`);
      if (url.pathname === "/gists" && (init.method ?? "GET") === "GET") return new Response("[]", { status: 200 });
      if (url.pathname === "/gists" && init.method === "POST") {
        const body = JSON.parse(String(init.body));
        expect(body.public).toBe(false);
        expect(body.files["iytdb-sync.json"].content).not.toContain("Pixel Kitchen");
        return new Response(JSON.stringify({ id: "gist123", files: {} }), { status: 201 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      const saved: unknown[] = [];
      const storage = { load: async () => null, save: async (c: unknown) => void saved.push(c) };
      const { MemoryStore, demoSnapshot, replaceSnapshot } = await import("@iytdb/core");
      const store = new MemoryStore();
      await replaceSnapshot(store, demoSnapshot(Date.now()));
      const r = await render(<Dashboard store={store} syncStorage={storage} />);
      cleanup = r.unmount;
      await goTo("/settings");
      const { act } = await import("react");
      const type = async (label: string, text: string) => {
        const el = r.container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
        await act(async () => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        });
        return el;
      };
      await type("GitHub token", "ghp_test");
      const pass = await type("Sync passphrase", "a long passphrase");
      await act(async () => {
        pass.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await new Promise((res) => setTimeout(res, 3000));
      });
      expect(calls).toEqual(["GET /gists", "POST /gists"]);
      expect(saved[0]).toMatchObject({ token: "ghp_test", passphrase: "a long passphrase", gistId: "gist123" });
      expect(r.container.textContent).toContain("Sync is on");
      expect(JSON.stringify(await store.getSettings())).not.toContain("ghp_test");
    } finally {
      globalThis.fetch = realFetch;
    }
  }, 15_000);
});

describe("log a video by link", () => {
  it("finds the link in shared text, looks the video up and logs it", async () => {
    const { videoFromSharedText } = await import("../src");
    expect(videoFromSharedText("Watch this! https://youtu.be/abcDEF12345?si=xyz")).toBe("abcDEF12345");
    expect(videoFromSharedText("https://m.youtube.com/watch?v=abcDEF12345&feature=share")).toBe("abcDEF12345");
    expect(videoFromSharedText("no link here")).toBeNull();

    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ title: "Shared from the app", author_name: "Phone Creator", author_url: "https://www.youtube.com/@phonecreator" }))) as typeof fetch;
    try {
      const { container, store } = await mount(false);
      await goTo(`/log?u=${encodeURIComponent("Look https://youtu.be/abcDEF12345?si=1")}`);
      const { act } = await import("react");
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      expect(container.textContent).toContain("Shared from the app");
      expect(container.textContent).toContain("Phone Creator");
      await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="4 stars"]')!.click());
      await act(async () => {
        container.querySelector(".log-link form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 30));
      });
      expect(container.textContent).toContain("Logged in your diary");
      expect((await store.getAll("diary"))[0]).toMatchObject({ videoId: "abcDEF12345", rating: 4 });
      expect(await store.get("videos", "abcDEF12345")).toMatchObject({ title: "Shared from the app", channelId: "@phonecreator" });
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
