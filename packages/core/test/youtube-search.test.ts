import { describe, expect, it } from "vitest";
import { pickSearchResult, searchResults, searchUrl } from "../src/youtube-search";

const renderer = (videoId: string, title: string, owner: string, length: string, browseId = "UC" + owner) => ({
  videoRenderer: {
    videoId,
    title: { runs: [{ text: title }] },
    lengthText: { simpleText: length },
    ownerText: { runs: [{ text: owner, navigationEndpoint: { browseEndpoint: { browseId, canonicalBaseUrl: `/@${owner}` } } }] },
  },
});

const page = (data: unknown) => `<html><script>var ytInitialData = ${JSON.stringify(data)};</script><script>var other = {"a":"}"};</script></html>`;

describe("YouTube search results", () => {
  const html = page({
    contents: {
      sectionListRenderer: {
        contents: [
          { itemSectionRenderer: { contents: [{ adSlotRenderer: {} }, renderer("aaaaaaaaaaa", "Fears to Fathom: Home Alone (reaction)", "Someone", "30:00")] } },
          { itemSectionRenderer: { contents: [renderer("bbbbbbbbbbb", "Fears to Fathom: Home Alone", "Markiplier", "21:33"), renderer("ccccccccccc", "Fears To Fathom: Norwood \"Hitchhike\" {part}", "Markiplier", "47:32")] } },
        ],
      },
    },
  });

  it("reads video results in order", () => {
    const results = searchResults(html);
    expect(results.map((r) => r.videoId)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]);
    expect(results[1]).toMatchObject({ title: "Fears to Fathom: Home Alone", channelName: "Markiplier", channelId: "UCMarkiplier", channelHandle: "@Markiplier", durationSec: 1293 });
  });

  it("picks the result matching title and channel", () => {
    const results = searchResults(html);
    expect(pickSearchResult(results, "Fears to Fathom: Home Alone", "Markiplier", 1293)?.videoId).toBe("bbbbbbbbbbb");
    expect(pickSearchResult(results, "Fears To Fathom: Norwood \"Hitchhike\" {part}", "Markiplier")?.videoId).toBe("ccccccccccc");
    expect(pickSearchResult(results, "Something else entirely", "Nobody")).toBeNull();
    expect(searchResults("<html>no data</html>")).toEqual([]);
  });

  it("builds the search URL", () => {
    expect(searchUrl("A & B", "Chan")).toBe("https://www.youtube.com/results?search_query=A%20%26%20B%20Chan");
  });
});
