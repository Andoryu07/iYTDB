import { describe, expect, it } from "vitest";
import { matchesPattern } from "../src/match-pattern";

describe("matchesPattern", () => {
  it("matches scheme, host and path", () => {
    expect(matchesPattern("https://andoryu07.github.io/iYTDB/*", "https://andoryu07.github.io/iYTDB/#/settings")).toBe(true);
    expect(matchesPattern("https://andoryu07.github.io/iYTDB/*", "https://andoryu07.github.io/other/")).toBe(false);
    expect(matchesPattern("https://andoryu07.github.io/iYTDB/*", "http://andoryu07.github.io/iYTDB/")).toBe(false);
    expect(matchesPattern("https://andoryu07.github.io/iYTDB/*", "https://evil.github.io/iYTDB/")).toBe(false);
  });
  it("ignores ports when the pattern has none", () => {
    expect(matchesPattern("http://localhost/*", "http://localhost:5173/")).toBe(true);
    expect(matchesPattern("http://localhost/*", "http://localhost.evil.com/")).toBe(false);
  });
  it("supports wildcard subdomains", () => {
    expect(matchesPattern("https://*.youtube.com/*", "https://m.youtube.com/watch?v=1")).toBe(true);
    expect(matchesPattern("https://*.youtube.com/*", "https://youtube.com/")).toBe(true);
    expect(matchesPattern("https://*.youtube.com/*", "https://notyoutube.com/")).toBe(false);
  });
});
