<img src="branding/icon.svg" width="96" alt="iYTDB icon">

# iYTDB

**iYTDB**, the *Internet YouTube Database*, is a personal database of the YouTube videos you
watch — a Letterboxd/Netflix-style history for YouTube. A browser extension records what you actually watch, and a dashboard
(inside the extension and as an installable app for desktop and mobile) turns it into stats,
resume points and a watch diary.

Everything stays on your device. There is no account and no server.

## Features

- **Time watched** – today, this week, this month and all time, with daily and hour-of-day charts
  and watching streaks. Watch time follows where you are in each video: per video and day it is
  the current position minus where you started that day, so skipping ahead adds time, rewinding
  takes it away, and reaching the end (or logging the video) counts its full length. Pauses and
  ads don't count; live streams without a fixed length count real playing time.
- **Creators** – time spent per creator, share of your total, how many of their videos you've
  watched (tracked or logged in the diary), and a page per creator. While watching, a chip next to
  YouTube's Subscribe button and the toolbar popup show how many videos from that creator you've
  seen, and on a creator's channel page a progress ring shows what share of their videos you've
  watched (videos in your diary; ones you only started don't count).
- **Watched tags** – videos in your diary get a green *✓ Watched* tag on YouTube's video tiles,
  next to the views and upload date, and channel pages get a *Show only unwatched* button.
- **Continue watching** – iYTDB remembers where you left off and, when you reopen a video, offers
  to resume (or resumes automatically, with a "Start over" option). A link with `?t=` always wins.
- **Diary** – finished videos are logged automatically, once per day, with rewatches detected.
  Rate them with half stars, like them, add notes and tags, and filter by tag.
- **Categories** – each video keeps YouTube's category; a creator's category is the most common
  one among their videos unless you set your own. The overview shows watch time by category and
  the creators list can be filtered by it.
- **Lists and Watch later** – save videos to a built-in Watch later queue or your own lists, each
  with a note, from YouTube (*Save* next to *Log*) or from a video's page; reorder them and see
  which you've watched.
- **Goals** – a daily time budget with a gentle reminder on YouTube once it's used up, and a
  weekly goal of videos to finish, both with progress on the overview and in the popup.
- **Recap** – a "wrapped"-style recap for any month and a year in review: totals compared with the
  previous period, top creators, videos and categories, highlights and your highest rated videos.
- **Log from anywhere** – a *Log* button on YouTube watch pages and a *Now watching* card in the
  toolbar popup add the current video to the diary (date, rating, like, rewatch, notes). Logging a
  video counts its full length as watched that day, whatever tracking caught. Video menus (⋮) on
  YouTube's home, search and channel pages get *Log in iYTDB* and *Save to iYTDB list*, and any
  link can be logged from the dashboard's *Log a link* page.
- **Log at the end** – when a video finishes, iYTDB stops YouTube from playing the next one and
  opens the log dialog (can be turned off in Settings).
- **Android app** – the dashboard as an app that also tracks what you watch in the YouTube app
  (through Android's media notifications, with your permission) and appears in the YouTube app's
  *Share* menu to log a video. On iPhone, the installable web app accepts shared links instead.
- **Bulk-add liked videos** – on your *Liked videos* page (or any playlist) click *Add to iYTDB
  diary*. iYTDB collects the whole list and opens a review page where you choose which videos to
  log and set their dates, ratings, likes and notes before saving.
- **History** – one entry per video per day, showing where you are in the video now (it follows
  skips forward and back) and the watch time that counts for it, searchable.
- **Your data** – export to JSON (optionally encrypted with a passphrase), import by merging or
  replacing, demo data to try things out.
- **Sync** – the app and the extension merge their histories automatically when both are in the
  same browser. Between devices, turn on *Encrypted sync*: your history is encrypted on the
  device (AES-256-GCM, key derived from your passphrase) and kept in a private GitHub Gist, so
  GitHub only sees encrypted data; every device with the same token and passphrase merges in.
- Its own look: flat surfaces, a saturated accent, Bricolage Grotesque and JetBrains Mono type
  and a two-tone icon set; dark, black, light or system theme with eight accent colours, a side
  rail on desktop and a tab bar on phones.

## Repository layout

```
packages/
  core/        domain model, watch tracking, resume logic, stats, diary, storage, import/export
  ui/          React dashboard shared by the extension and the app
apps/
  extension/   Manifest V3 extension for Chrome, Edge and Firefox (desktop and Android)
  app/         installable web app (PWA) for desktop and mobile, works offline
  mobile/      Android app (Capacitor) wrapping the app, with YouTube app tracking and sharing
```

The packages are plain TypeScript consumed from source, so there is no separate build step for them.

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run build
```

This produces:

- `apps/extension/dist/chrome` – the extension for Chrome, Edge, Brave and other Chromium browsers
- `apps/extension/dist/firefox` – the extension for Firefox (desktop and Android, version 128+)
- `apps/app/dist` – the app, ready to host on any static host

### Load the extension

- **Chrome / Edge**: open `chrome://extensions`, enable *Developer mode*, choose *Load unpacked*
  and select `apps/extension/dist/chrome`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, choose *Load Temporary Add-on* and
  select `apps/extension/dist/firefox/manifest.json`.
- **Firefox for Android**: install the signed add-on, or test with
  [`web-ext run -t firefox-android`](https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/).

Then play any video on youtube.com (or m.youtube.com). Click the toolbar icon for today's stats
and the video you're watching, or open the dashboard from there. To bring in videos you watched
before installing iYTDB, open https://www.youtube.com/playlist?list=LL and click
*Add liked videos to iYTDB diary*.

### Run the app

```bash
npm run dev
```

The app opens with an empty history. Install the extension in the same browser to sync with it,
import an export file, or load demo data from *Settings*. Production builds register a service
worker, so the app can be installed ("Install app" / "Add to Home Screen") and works offline.

The extension syncs with the app hosted at `https://andoryu07.github.io/iYTDB/` (see
`APP_MATCHES` in `apps/extension/src/manifest.ts`). To publish it there, enable GitHub Pages for
the repository and deploy the contents of `apps/app/dist`. Development builds of the extension
(`npm run watch -w @iytdb/extension`, or `--dev-app`) also sync with the app on `localhost`.

### Android app

Every push builds a debug APK in GitHub Actions: open the latest run under *Actions*, download
the **iytdb-android-apk** artifact, unzip it and install `app-debug.apk` on the phone (allow
installing from unknown sources). To build it yourself you need JDK 21 and the Android SDK:

```bash
npm run build -w @iytdb/app
```

```bash
cd apps/mobile && npx cap sync android && cd android && ./gradlew assembleDebug
```

In the app, *Settings → YouTube app tracking → Allow access* grants notification access, which
lets iYTDB see the title, channel and position of what plays in the YouTube app. The app doesn't
report video ids, so iYTDB matches each watch through YouTube search when you open iYTDB. See
[TESTING.md](TESTING.md) for step-by-step checks of every feature, including the phone.

## Development

```bash
npm test             # unit tests (vitest)
npm run typecheck    # TypeScript across all packages
npm run test:e2e     # end-to-end checks in Chromium (needs Playwright with its Chromium installed)
```

The end-to-end checks load the built extension into Chromium against mocked YouTube pages. They
play a video and verify what was recorded (including the creator's profile picture), log it from
the watch page and from the popup, check the channel page progress ring and the resume prompt,
bulk-add playlists in both the classic and the newer YouTube list layouts through the review
page, and check that the app and the extension sync with each other.

Useful scripts in `apps/extension`:

```bash
npm run watch -w @iytdb/extension     # rebuild the Chrome extension on change
npm run icons -w @iytdb/extension     # render branding/icon.svg to the extension's and app's PNGs (needs Playwright)
```

## How tracking works

1. A small script runs in YouTube's own page to read the player's metadata (video id, title,
   channel id, duration); a content script falls back to reading the page when needed.
2. The content script samples the `<video>` element every second and on media events. The
   `WatchTracker` in `packages/core` turns those samples into watch sessions, counting only real
   playing time and splitting sessions after long pauses. Throttled background tabs and sleeping
   machines are handled by trusting how far the playhead moved.
3. Every 10 seconds, on pause and when the tab is hidden or closed, the session and the current
   position go to the background, where the `Recorder` stores them in IndexedDB, keeps the resume
   point and logs finished videos in the diary.
4. Creators missing a profile picture (or only known by their @handle, e.g. from a playlist) are
   looked up on their channel page by the background now and then, and each stored video is
   checked once against YouTube's public oEmbed endpoint so it sits under the right creator.

## Credits

Bricolage Grotesque (by Mathieu Triay) and JetBrains Mono (by JetBrains), both used under the
SIL Open Font License and bundled from the [Fontsource](https://fontsource.org) packages, which
include the licence texts.

## Roadmap

Ideas for what comes next:

- Import from Google Takeout watch history
- Native wrappers: Tauri for desktop, Safari extension for iOS/macOS
- A signed release build of the Android app
- Publishing the extension to the Chrome Web Store and addons.mozilla.org
