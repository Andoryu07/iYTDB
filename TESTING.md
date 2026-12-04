# Testing the features added on 3–4 December 2026

Each case lists what to prepare, the steps, and what you should see. Cases marked
**(automated)** are also covered by the unit tests (`npm test`) or the end-to-end checks
(`npm run test:e2e`), which run against mocked YouTube pages — please still try them on the real
YouTube site, since YouTube's pages change often.

## Before you start

**Desktop (Brave / Chrome / Edge)**

1. Get the latest build: download **iytdb-extension** from the latest
   [CI run](https://github.com/Andoryu07/iYTDB/actions) (or `git pull && npm run build`).
2. `brave://extensions` → reload ↻ iYTDB (or *Load unpacked* → `apps/extension/dist/chrome`).
3. Refresh any open YouTube tabs.
4. Open the dashboard from the toolbar popup → *Open dashboard*.

**Android phone**

1. On a computer, download **iytdb-android-apk** from the latest
   [CI run](https://github.com/Andoryu07/iYTDB/actions) and unzip it → `app-debug.apk`.
2. Copy the APK to the phone (USB, Google Drive, e-mail to yourself…) and open it.
3. Android asks to allow installing from this source (e.g. *Files* or *Chrome*) → allow → *Install*.
   Play Protect may warn that the app is unknown; choose *Install anyway*. (It is a debug build
   signed with a development key, which is why the warning appears.)
4. Open **iYTDB** from the app drawer. You should see the dashboard with the iYTDB icon and a
   dark splash screen.

---

## 1. Watched tag in playlists (fix)

- **Setup:** a video you have logged, inside a playlist (e.g. *Markiplier – Fears to Fathom in order*).
- **Steps:** open a video of that playlist so the playlist panel shows on the right; press F5.
- **Expected:** for logged videos the green **✓ WATCHED** tag sits after the creator's name in the
  panel — never in the column with the position numbers (1, 2, 3…), before or after F5. **(automated)**

## 2. No second diary entry after rating an auto-logged video (fix)

- **Setup:** Settings → *Log finished videos in the diary* = ON.
- **Steps:** watch a short video to the end (it is auto-logged; with case 11 enabled the log dialog
  opens — rate it there), or rate it afterwards with the **✓ Logged** button or the popup.
- **Expected:** Diary shows **one** entry for that video today, now with your rating. Using
  *Log again* is the only way to add a second entry. **(automated)**

## 3. On/off switches (fix)

- **Steps:** Dashboard → Settings → toggle any switch.
- **Expected:** OFF = empty outlined track, grey knob on the left, `OFF` label. ON = filled accent
  colour, knob on the right, `ON` label.

## 4. Channel ring without caption (fix)

- **Steps:** open any creator's channel page on YouTube.
- **Expected:** the ring next to *Subscribe* reads e.g. `1 of 66 videos watched` with no "iYTDB"
  text underneath.

## 5. Categories

- **Steps:**
  1. Play any video for ~20 seconds (this records YouTube's category, e.g. *Gaming*).
  2. Dashboard → Creators → open that creator.
  3. Under the name you should see the category with `· from YouTube`. Type a category (e.g.
     `Horror games`) in *Add a category* → *Add*.
  4. Dashboard → Overview: find the **By category** card.
  5. Dashboard → Creators: click the `Horror games` chip.
- **Expected:** the creator shows your category (and *Reset* brings back YouTube's); the overview
  lists watch time per category; the Creators filter shows only that creator. **(automated)**

## 6. Diary tags

- **Steps:**
  1. On YouTube, click **＋ Log** / **✓ Logged** → *Tags (comma separated)*: `lore, comfort watch` → Save.
  2. Dashboard → Diary.
  3. Click the `#lore` chip above the entries.
- **Expected:** the entry shows `#lore #comfort watch`; the chip filters the diary to tagged entries.
  Tags typed in the dashboard's log form are suggested from ones used before. **(automated)**

## 7. Lists and Watch later

- **Steps (YouTube):** on a watch page click **☆ Save** next to Log → *Watch later* is ticked →
  write a note → Save.
- **Expected:** the button turns into **✓ Saved**.
- **Steps (dashboard):** Lists → *Watch later*: the video is listed with your note. Edit the note
  (click outside to save), use ↑ ↓ to reorder, tick *Hide watched*. Back on Lists, create a list
  `Video essays`, open any video's page in the dashboard → *+ Add to list* → tick it → Save.
- **Expected:** everything sticks after reloading the dashboard. **(automated)**

## 8. Goals and the daily budget reminder

- **Steps:**
  1. Settings → Goals → *Daily time budget* = 15 minutes; *Weekly goal* = 5.
  2. Overview and the toolbar popup show **Today's budget** and **This week's goal** bars.
  3. Watch videos until today's watch time passes 15 minutes (check the Overview's *Today* number).
- **Expected:** within about a minute of passing it, a small note appears over the player:
  *"You've reached today's 15 min YouTube budget…"* with **OK** and **Remind me in 15 min**.
  It appears once per day; *Remind me in 15 min* brings it back 15 minutes later. The budget bar
  turns orange; the weekly bar turns green when 5 videos are logged this week. **(automated)**

## 9. Recap

- **Steps:** Overview → *Your December recap →*. Use the year button and the month menu.
- **Expected:** a big total with the change from the previous period, videos/creators/new
  creators/active days/streak, top creators, most watched videos, categories, highlights
  (biggest day, favourite time) and your highest rated videos. **(automated)**

## 10. Encrypted sync and encrypted backups

**Backups**

- **Steps:** Settings → Your data → *Export encrypted…* → passphrase (8+ characters) → *Export
  encrypted*. Then *Import…* → choose that file → enter the passphrase → *Open backup* → *Merge*.
- **Expected:** the file contains no readable titles (open it in a text editor); a wrong
  passphrase shows *Wrong passphrase, or the file was changed*. **(automated)**

**Sync between two devices** (e.g. Brave on the computer + the Android app)

1. Create a GitHub token: Settings → Encrypted sync → *create one* (opens GitHub with only the
   **gist** permission ticked) → *Generate token* → copy it.
2. Computer: paste the token, choose a passphrase → *Turn on sync*. Expect *"Sync is on…"* and a
   new **secret** gist called *"iYTDB encrypted sync — do not edit"* at
   https://gist.github.com — its content is unreadable.
3. Phone (Android app → Settings → Encrypted sync): same token and passphrase → *Turn on sync*.
   Expect *"Synced: merged with your other devices."* and your computer's diary on the phone.
4. Log a video on the phone → Settings → *Sync now*; on the computer press *Sync now* (or wait up
   to 30 minutes).
- **Expected:** both devices end up with both entries. A wrong passphrase on one device shows an
  error and changes nothing. **(automated)**

## 11. Stop autoplay at the end and open the log dialog

- **Setup:** Settings → Tracking → *Ask to log when a video ends* = ON (the default). YouTube's
  autoplay switch can stay on.
- **Steps:** open a short video (or skip to ~10 seconds before the end) and let it finish. Try
  once inside a playlist too.
- **Expected:** the video stops a split second before the end, YouTube does **not** jump to the
  next video, and the log dialog opens (editing today's entry if it was just auto-logged). Turning
  the setting OFF restores YouTube's normal autoplay. **(automated)**

## 12. Log or save from the ⋮ menu (home, search, channel pages)

- **Steps:** on YouTube's home page, click the **⋮** of any video (without opening it).
- **Expected:** the menu starts with **✎ Log in iYTDB** and **☆ Save to iYTDB list**. *Log in iYTDB*
  closes YouTube's menu and opens the log dialog for that video (title and creator filled in);
  saving adds it to the diary and its tile gets the **✓ WATCHED** tag. *Save to iYTDB list* opens
  the list picker. **(automated, with a mocked menu — please check YouTube's real menu)**
- If the items don't appear on the real site, tell me which page it was; YouTube has several menu
  layouts.

## 13. Log a video by link (any device, including iPhone)

- **Steps:** Dashboard → Diary → *Log a link* → paste e.g. `https://youtu.be/dQw4w9WgXcQ` → *Open*.
- **Expected:** the video's thumbnail, title and creator appear; rate → *Log* → *"Logged in your
  diary."*; or *Save to Watch later instead*. Text with a link inside ("Watch this https://…")
  works too. **(automated)**

---

## 14. Android app (manual tests — needs a phone)

These could not be run in CI (no phone/emulator there); the APK is compiled in CI on every push.

### 14a. Share a video from the YouTube app

1. In the YouTube app, open any video → **Share** → choose **iYTDB** (scroll the share sheet; you
   can pin it).
2. **Expected:** iYTDB opens on *Log a video* with that video's thumbnail, title and creator.
   Rate it → *Log* → it is in the Diary. *Save to Watch later instead* adds it to Lists.
3. Share a second video while iYTDB is already open in the background → it switches to that video.

### 14b. Track what you watch in the YouTube app

1. iYTDB app → Settings → **YouTube app tracking** → *Allow access*. Android opens *Notification
   access* (Device & app notifications) → enable **iYTDB**.
   - On Android 13+ the switch may be greyed out with *"Restricted setting"* because the app
     wasn't installed from the Play Store. Then: Settings → Apps → iYTDB → ⋮ (top right) →
     **Allow restricted settings** → confirm, and enable notification access again.
2. Back in iYTDB, Settings should show *Access allowed* and an **On** badge.
3. Open the YouTube app, play a video for at least ~30 seconds, pause it (or play another video).
4. Switch back to iYTDB (or Settings → *Import now*).
5. **Expected:** *"Imported 1 watch"*; History shows the video under today with the position you
   reached; Overview's *Today* grows; finishing a video adds it to the Diary automatically.
   Sessions recorded this way show the device "YouTube app" on the video's page.
6. Airplane mode test: watch something offline-capable or with mobile data off for iYTDB, then
   import → *"… waiting to be looked up"*; turn data back on and reopen iYTDB → it is imported.

**Known limitations:** the YouTube app only reports the title, channel, length and position — not
the video's id — so iYTDB finds the video through YouTube search. A video can occasionally fail to
match (counted as *couldn't be matched*) if its title is very generic. Ads that play inside the
YouTube app may show up as their own short entries if they report a title. iOS doesn't allow any
app to see what another app is playing, so this part is Android-only; on iPhone use *Log a link*
(case 13) with links copied from the YouTube app.

### 14c. Dashboard on the phone

- Open each tab (Overview, Continue, Creators, History, Diary, Lists, Settings): the bottom tab bar
  fits all seven, nothing overflows sideways, and the Recap and Lists pages scroll normally.

### 14d. Firefox for Android (alternative with full tracking in the browser)

- Install the Firefox build of the extension (`apps/extension/dist/firefox`, see the README) in
  Firefox for Android and use m.youtube.com: tracking, resume, Log/Save and Watched tags work as on
  desktop.
