// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fromData, fromDom } from "../src/content/playlist-reader";

describe("fromData", () => {
  it("reads classic playlist renderers", () => {
    expect(
      fromData({
        videoId: "abcdefghijk",
        title: { runs: [{ text: "Classic" }] },
        lengthSeconds: "125",
        shortBylineText: { runs: [{ text: "Maker", navigationEndpoint: { browseEndpoint: { browseId: "UCmaker", canonicalBaseUrl: "/@maker" } } }] },
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg?x=1", width: 336 }] },
      }),
    ).toEqual({
      videoId: "abcdefghijk",
      title: "Classic",
      durationSec: 125,
      channelId: "UCmaker",
      channelHandle: "@maker",
      channelName: "Maker",
      thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    });
  });

  it("reads newer lockup view models", () => {
    const lockup = {
      contentId: "lockupvid01",
      contentImage: {
        thumbnailViewModel: {
          image: { sources: [{ url: "https://i.ytimg.com/vi/lockupvid01/hqdefault.jpg", width: 480 }] },
          overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [{ thumbnailBadgeViewModel: { text: "12:34" } }] } }],
        },
      },
      metadata: {
        lockupMetadataViewModel: {
          title: { content: "Lockup title" },
          image: { decoratedAvatarViewModel: { avatar: { avatarViewModel: { image: { sources: [{ url: "https://yt3.ggpht.com/a", width: 68 }] } } } } },
          metadata: {
            contentMetadataViewModel: {
              metadataRows: [
                {
                  metadataParts: [
                    {
                      text: {
                        content: "Lockup Creator",
                        commandRuns: [{ onTap: { innertubeCommand: { browseEndpoint: { browseId: "UClockup", canonicalBaseUrl: "/@lockup" } } } }],
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    };
    expect(fromData(lockup)).toEqual({
      videoId: "lockupvid01",
      title: "Lockup title",
      durationSec: 754,
      channelId: "UClockup",
      channelHandle: "@lockup",
      channelName: "Lockup Creator",
      thumbnailUrl: "https://i.ytimg.com/vi/lockupvid01/hqdefault.jpg",
    });
  });

  it("skips deleted and private videos", () => {
    expect(fromData({ videoId: "deletedvid1", title: { runs: [{ text: "[Deleted video]" }] } })).toBeNull();
  });
});

describe("fromDom", () => {
  it("reads plain markup", () => {
    document.body.innerHTML = `<div id="item">
      <a href="/watch?v=domvideo001&list=LL&index=1"><span class="badge">3:05</span></a>
      <a id="video-title" href="/watch?v=domvideo001&list=LL" title="From the DOM">From the DOM</a>
      <a href="/@domcreator">Dom Creator</a>
    </div>`;
    expect(fromDom(document.getElementById("item")!)).toEqual({
      videoId: "domvideo001",
      title: "From the DOM",
      durationSec: 185,
      channelName: "Dom Creator",
      channelHandle: "@domcreator",
    });
  });
});
