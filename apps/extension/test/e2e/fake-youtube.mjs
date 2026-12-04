// A tiny stand-in for a YouTube watch page used by the end-to-end checks.
// The <video> plays a canvas stream so that currentTime really advances.
export function fakeWatchPage({ videoId, title = "Fake video", channelId = "UCfakechannel000000000", author = "Fake Creator", lengthSeconds = 600, finite = false }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} - YouTube</title></head><body>
<ytd-app>
  <div id="movie_player" class="html5-video-player" style="position:relative;width:640px;height:360px">
    <video class="html5-main-video" muted playsinline></video>
  </div>
  <ytd-watch-metadata>
    <h1>${title}</h1>
    <div id="top-row" style="display:flex;justify-content:space-between;align-items:flex-start">
      <div id="owner" style="display:flex;align-items:center">
        <ytd-video-owner-renderer><ytd-channel-name><a href="/@fakecreator">${author}</a></ytd-channel-name></ytd-video-owner-renderer>
        <div id="subscribe-button"><button style="height:36px">Subscribe</button></div>
      </div>
      <div id="actions"><button>Like</button><button>Share</button></div>
    </div>
  </ytd-watch-metadata>
</ytd-app>
<script>
  const player = document.getElementById("movie_player");
  document.querySelector("ytd-video-owner-renderer").data = {
    navigationEndpoint: { browseEndpoint: { browseId: ${JSON.stringify(channelId)} } },
    thumbnail: { thumbnails: [{ url: "https://yt3.ggpht.com/fake-avatar=s48-c-k-c0x00ffffff-no-rj", width: 48 }, { url: "https://yt3.ggpht.com/fake-avatar=s88-c-k-c0x00ffffff-no-rj", width: 88 }] },
  };
  const response = { microformat: { playerMicroformatRenderer: { category: "Gaming" } }, videoDetails: { videoId: ${JSON.stringify(videoId)}, title: ${JSON.stringify(title)}, author: ${JSON.stringify(author)}, channelId: ${JSON.stringify(channelId)}, lengthSeconds: "${lengthSeconds}" } };
  player.getPlayerResponse = () => response;
  player.getVideoData = () => ({ video_id: response.videoDetails.videoId, title: response.videoDetails.title, author: response.videoDetails.author });
  const canvas = document.createElement("canvas");
  canvas.width = 16; canvas.height = 16;
  const ctx = canvas.getContext("2d");
  setInterval(() => { ctx.fillStyle = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"); ctx.fillRect(0, 0, 16, 16); }, 50);
  const video = player.querySelector("video");
  if (${finite}) {
    // A real, silent ${"${lengthSeconds}"}-second WAV, so the video can actually end.
    const rate = 8000, n = rate * ${lengthSeconds};
    const buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    w(36, "data"); dv.setUint32(40, n * 2, true);
    video.src = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    // Like YouTube's autoplay: jump to another video when this one ends.
    video.addEventListener("ended", () => { window.__autoplayed = true; location.href = "/watch?v=autoplayed1"; });
  } else {
    video.srcObject = canvas.captureStream(20);
  }
  window.__play = () => video.play();
  window.__pause = () => video.pause();
</script>
</body></html>`;
}

// A stand-in for a playlist page (e.g. Liked videos). Items carry YouTube-style
// render data; more items load when the continuation element is scrolled into view.
export function fakePlaylistPage({ title = "Liked videos", total = 130, batch = 50 }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} - YouTube</title></head><body>
<ytd-app>
  <ytd-playlist-header-renderer><h1>${title}</h1></ytd-playlist-header-renderer>
  <ytd-playlist-video-list-renderer><div id="contents"></div></ytd-playlist-video-list-renderer>
</ytd-app>
<script>
  const total = ${total}, batch = ${batch};
  const contents = document.getElementById("contents");
  let loaded = 0, loading = false;
  function addBatch() {
    document.querySelector("ytd-continuation-item-renderer")?.remove();
    for (let i = 0; i < batch && loaded < total; i++, loaded++) {
      const id = ("pl" + String(loaded).padStart(9, "0")).slice(0, 11);
      const el = document.createElement("ytd-playlist-video-renderer");
      el.style.display = "block";
      el.style.height = "60px";
      el.textContent = "Video " + loaded;
      const channel = loaded % 3;
      el.data = {
        videoId: id,
        title: { runs: [{ text: "Liked video " + loaded }] },
        lengthSeconds: String(60 + loaded),
        shortBylineText: { runs: [{ text: "Creator " + channel, navigationEndpoint: { browseEndpoint: { browseId: "UCcreator" + channel + "xxxxxxxxxxx", canonicalBaseUrl: "/@creator" + channel } } }] },
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg?sqp=x", width: 336 }] },
      };
      contents.append(el);
    }
    // A deleted video, which has no channel.
    if (loaded === batch) {
      const gone = document.createElement("ytd-playlist-video-renderer");
      gone.data = { videoId: "deletedvid1", title: { runs: [{ text: "[Deleted video]" }] } };
      contents.append(gone);
    }
    if (loaded < total) {
      const more = document.createElement("ytd-continuation-item-renderer");
      more.style.display = "block";
      more.style.height = "20px";
      contents.append(more);
    }
    loading = false;
  }
  addBatch();
  window.addEventListener("scroll", () => {
    const more = document.querySelector("ytd-continuation-item-renderer");
    if (!more || loading) return;
    if (more.getBoundingClientRect().top < innerHeight) {
      loading = true;
      setTimeout(addBatch, 200);
    }
  });
</script>
</body></html>`;
}

// Newer layout: lockup view models, and no loader element — more items appear
// when scrolling near the bottom.
export function fakeLockupPlaylistPage({ title = "Saved", total = 75, batch = 30 }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} - YouTube</title></head><body>
<ytd-browse page-subtype="playlist">
  <yt-page-header-view-model><h1>${title}</h1></yt-page-header-view-model>
  <div id="primary"><div id="contents"></div></div>
</ytd-browse>
<script>
  const total = ${total}, batch = ${batch};
  const contents = document.getElementById("contents");
  let loaded = 0, loading = false;
  function addBatch() {
    for (let i = 0; i < batch && loaded < total; i++, loaded++) {
      const id = ("lk" + String(loaded).padStart(9, "0")).slice(0, 11);
      const el = document.createElement("yt-lockup-view-model");
      el.style.display = "block";
      el.style.height = "80px";
      el.data = {
        contentId: id,
        contentImage: { thumbnailViewModel: { image: { sources: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", width: 480 }] }, overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [{ thumbnailBadgeViewModel: { text: "4:0" + (loaded % 10) } }] } }] } },
        metadata: { lockupMetadataViewModel: { title: { content: "Lockup video " + loaded }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "Lockup Creator", commandRuns: [{ onTap: { innertubeCommand: { browseEndpoint: { browseId: "UClockupcreatorxxxxxxx", canonicalBaseUrl: "/@lockupcreator" } } } }] } }] }] } } } },
      };
      contents.append(el);
    }
    loading = false;
  }
  addBatch();
  window.addEventListener("scroll", () => {
    if (loading || loaded >= total) return;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 50) {
      loading = true;
      setTimeout(addBatch, 300);
    }
  });
</script>
</body></html>`;
}

// A channel page with YouTube-style page data and the newer header layout.
export function fakeChannelPage({ channelId = "UCfakechannel000000000", name = "Fake Creator", videos = 40, handle = "@fakecreator" }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${name} - YouTube</title></head><body>
<ytd-browse>
  <yt-page-header-view-model>
    <h1>${name}</h1>
    <div>${handle} • 1.2K subscribers • ${videos} videos</div>
    <div style="display:flex;flex-direction:column;align-items:center"><yt-flexible-actions-view-model style="display:flex;align-items:center;gap:8px"><div><button style="height:36px">Subscribe</button></div><div><button style="height:36px">Community</button></div></yt-flexible-actions-view-model></div>
  </yt-page-header-view-model>
  <div id="contents" style="display:grid;grid-template-columns:repeat(3,300px);gap:16px;font:14px Roboto,Arial,sans-serif">
    <ytd-rich-item-renderer id="tile-watched">
      <yt-lockup-view-model>
        <a href="/watch?v=e2eVideo001"><div style="width:300px;height:168px;background:#333"></div></a>
        <h3><a href="/watch?v=e2eVideo001">Fake video</a></h3>
        <yt-content-metadata-view-model>
          <div class="ytContentMetadataViewModelMetadataRow"><a href="/@fakecreator">Fake Creator</a></div>
          <div class="ytContentMetadataViewModelMetadataRow" style="display:flex;align-items:baseline;gap:4px;white-space:nowrap;overflow:hidden"><span class="ytAttributedString">▷ 675k</span><span class="ytAttributedString">4 mo ago</span></div>
        </yt-content-metadata-view-model>
      </yt-lockup-view-model>
    </ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="tile-unwatched">
      <div id="details">
        <a id="thumbnail" href="/watch?v=e2eUnseen01"><div style="width:300px;height:168px;background:#555"></div></a>
        <a id="video-title-link" href="/watch?v=e2eUnseen01">Not watched yet</a>
        <ytd-video-meta-block><div id="metadata"><div id="metadata-line"><span class="inline-metadata-item">12k views</span> <span class="inline-metadata-item">1 day ago</span></div></div></ytd-video-meta-block>
      </div>
    </ytd-rich-item-renderer>
  </div>
</ytd-browse>
<script>
  document.querySelector("ytd-browse").data = {
    contents: { items: Array.from({ length: 500 }, (_, i) => ({ richItemRenderer: { content: { id: i, text: { content: "filler" } } } })) },
    metadata: { channelMetadataRenderer: { externalId: ${JSON.stringify(channelId)}, title: ${JSON.stringify(name)} } },
    header: { pageHeaderRenderer: { content: { pageHeaderViewModel: { metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "1.2K subscribers" } }, { text: { content: "${videos} videos" } }] }] } } } } } },
  };
  document.querySelector("ytd-browse").data.metadata.channelMetadataRenderer.vanityChannelUrl = "http://www.youtube.com/${handle}";
  // In-page navigation to another channel: the URL changes first, the page data a moment later.
  window.__switchChannel = () => {
    history.pushState(null, "", "/@othercreator/videos");
    document.dispatchEvent(new Event("yt-navigate-finish"));
    setTimeout(() => {
      document.querySelector("yt-page-header-view-model h1").textContent = "Other Creator";
      document.querySelector("ytd-browse").data = {
        metadata: { channelMetadataRenderer: { externalId: "UCothercreatorxxxxxxxx", title: "Other Creator", vanityChannelUrl: "http://www.youtube.com/@othercreator" } },
        header: { text: { content: "12 videos" } },
      };
    }, 1500);
  };
</script>
</body></html>`;
}

// A home page with two tiles whose ⋮ buttons open YouTube's (classic) menu popup.
export function fakeHomePage() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>YouTube</title></head><body style="font:14px Roboto,Arial,sans-serif">
<ytd-app>
  <div id="contents" style="display:grid;grid-template-columns:repeat(2,320px);gap:16px">
    <ytd-rich-item-renderer id="home-tile-1">
      <div id="details">
        <a id="thumbnail" href="/watch?v=homevideo01"><div style="width:320px;height:180px;background:#444"></div><span class="badge-shape-wiz__text">12:34</span></a>
        <a id="video-title-link" href="/watch?v=homevideo01" title="Home tile video">Home tile video</a>
        <ytd-channel-name><a href="/@homecreator">Home Creator</a></ytd-channel-name>
        <ytd-menu-renderer><yt-icon-button id="menu-1"><button aria-label="Action menu">⋮</button></yt-icon-button></ytd-menu-renderer>
      </div>
    </ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="home-tile-2">
      <yt-lockup-view-model>
        <a href="/watch?v=homevideo02"><div style="width:320px;height:180px;background:#666"></div></a>
        <h3><a href="/watch?v=homevideo02">Newer layout video</a></h3>
        <div class="yt-lockup-metadata-view-model__menu-button"><button aria-label="More actions" id="menu-2">⋮</button></div>
      </yt-lockup-view-model>
    </ytd-rich-item-renderer>
  </div>
</ytd-app>
<ytd-popup-container>
  <tp-yt-iron-dropdown aria-hidden="true" style="display:none;position:fixed;top:220px;left:340px;background:#222;color:#fff;width:260px">
    <ytd-menu-popup-renderer style="display:block">
      <tp-yt-paper-listbox id="items" style="display:block">
        <ytd-menu-service-item-renderer style="display:block;padding:8px 16px">Add to queue</ytd-menu-service-item-renderer>
        <ytd-menu-service-item-renderer style="display:block;padding:8px 16px">Save to Watch Later</ytd-menu-service-item-renderer>
        <ytd-menu-service-item-renderer style="display:block;padding:8px 16px">Not interested</ytd-menu-service-item-renderer>
      </tp-yt-paper-listbox>
    </ytd-menu-popup-renderer>
  </tp-yt-iron-dropdown>
</ytd-popup-container>
<script>
  const dropdown = document.querySelector("tp-yt-iron-dropdown");
  const open = () => setTimeout(() => { dropdown.style.display = "block"; dropdown.removeAttribute("aria-hidden"); }, 120);
  const close = () => { dropdown.style.display = "none"; dropdown.setAttribute("aria-hidden", "true"); };
  for (const b of document.querySelectorAll("[aria-label='Action menu'], [aria-label='More actions']")) b.addEventListener("click", open);
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
</script>
</body></html>`;
}
