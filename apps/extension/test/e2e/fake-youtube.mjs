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
    <div id="top-row">
      <ytd-video-owner-renderer><ytd-channel-name><a href="/@fakecreator">${author}</a></ytd-channel-name></ytd-video-owner-renderer>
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
