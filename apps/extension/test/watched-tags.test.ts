// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { findDateElement } from "../src/content/watched-tags";

describe("findDateElement", () => {
  it("finds the upload date whatever the classes are called", () => {
    document.body.innerHTML = `<div id="tile">
      <h3><span>Some title that says 2 days ago</span></h3>
      <div class="ytNewRow"><span class="a">▷ 675k</span><span class="b">4 mo ago</span></div>
    </div>`;
    expect(findDateElement(document.getElementById("tile")!)?.textContent).toBe("4 mo ago");
  });

  it("falls back to the views", () => {
    document.body.innerHTML = `<div id="tile"><div><span>12K views</span></div></div>`;
    expect(findDateElement(document.getElementById("tile")!)?.textContent).toBe("12K views");
  });

  it("handles streams and premieres", () => {
    document.body.innerHTML = `<div id="tile"><span>3.1K views</span><span>Streamed 2 weeks ago</span></div>`;
    expect(findDateElement(document.getElementById("tile")!)?.textContent).toBe("Streamed 2 weeks ago");
  });
});

describe("playlist rows", () => {
  it("never mistakes the position number for a view count", () => {
    document.body.innerHTML = `<div id="tile"><div id="index-container"><span id="index">2</span></div><span>Markiplier</span></div>`;
    expect(findDateElement(document.getElementById("tile")!)).toBeNull();
  });

  it("puts the tag after the creator's name in the playlist panel", async () => {
    const { placeTag } = await import("../src/content/watched-tags");
    document.body.innerHTML = `<ytd-playlist-panel-video-renderer id="row">
      <div id="index-container"><span id="index">3</span></div>
      <div id="meta"><h4><span id="video-title">Fears To Fathom: Carson House</span></h4>
        <div id="byline-container"><span id="byline">Markiplier</span></div></div>
    </ytd-playlist-panel-video-renderer>`;
    const tag = document.createElement("iytdb-watched");
    placeTag(document.getElementById("row")!, tag);
    expect(tag.parentElement?.id).toBe("byline-container");
    expect(tag.previousElementSibling?.id).toBe("byline");
  });
});
