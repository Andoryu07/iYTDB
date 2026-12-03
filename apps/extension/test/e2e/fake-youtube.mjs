// A tiny stand-in for a YouTube watch page used by the end-to-end checks.
// The <video> plays a canvas stream so that currentTime really advances.
export function fakeWatchPage({ videoId, title = "Fake video", channelId = "UCfakechannel000000000", author = "Fake Creator", lengthSeconds = 600 }) {
  return `<!doctype html><html><head><title>${title} - YouTube</title></head><body>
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
  const response = { videoDetails: { videoId: ${JSON.stringify(videoId)}, title: ${JSON.stringify(title)}, author: ${JSON.stringify(author)}, channelId: ${JSON.stringify(channelId)}, lengthSeconds: "${lengthSeconds}" } };
  player.getPlayerResponse = () => response;
  player.getVideoData = () => ({ video_id: response.videoDetails.videoId, title: response.videoDetails.title, author: response.videoDetails.author });
  const canvas = document.createElement("canvas");
  canvas.width = 16; canvas.height = 16;
  const ctx = canvas.getContext("2d");
  setInterval(() => { ctx.fillStyle = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"); ctx.fillRect(0, 0, 16, 16); }, 50);
  const video = player.querySelector("video");
  video.srcObject = canvas.captureStream(20);
  window.__play = () => video.play();
  window.__pause = () => video.pause();
</script>
</body></html>`;
}

// A stand-in for a playlist page (e.g. Liked videos). Items carry YouTube-style
// render data; more items load when the continuation element is scrolled into view.
export function fakePlaylistPage({ title = "Liked videos", total = 130, batch = 50 }) {
  return `<!doctype html><html><head><title>${title} - YouTube</title></head><body>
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
