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
