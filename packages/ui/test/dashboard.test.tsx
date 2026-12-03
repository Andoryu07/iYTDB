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
