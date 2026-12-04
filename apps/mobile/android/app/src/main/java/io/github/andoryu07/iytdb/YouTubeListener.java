package io.github.andoryu07.iytdb;

import android.content.ComponentName;
import android.content.Context;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSession;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.notification.NotificationListenerService;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Follows what the YouTube app plays through its media session (the same
 * information shown in the phone's media controls: title, channel, length and
 * position) and records each stretch of playback for the web app to import.
 * Notification access is only needed to be allowed to see media sessions;
 * notifications themselves are ignored.
 */
public class YouTubeListener extends NotificationListenerService {

    static final String YOUTUBE = "com.google.android.youtube";

    private MediaSessionManager sessions;
    private final Map<MediaSession.Token, Tracker> trackers = new HashMap<>();
    private final MediaSessionManager.OnActiveSessionsChangedListener onSessionsChanged = this::update;

    @Override
    public void onListenerConnected() {
        sessions = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
        ComponentName me = new ComponentName(this, YouTubeListener.class);
        try {
            sessions.addOnActiveSessionsChangedListener(onSessionsChanged, me, new Handler(Looper.getMainLooper()));
            update(sessions.getActiveSessions(me));
        } catch (SecurityException e) {
            // Access was revoked in the meantime.
        }
    }

    @Override
    public void onListenerDisconnected() {
        if (sessions != null) sessions.removeOnActiveSessionsChangedListener(onSessionsChanged);
        for (Tracker t : trackers.values()) t.close();
        trackers.clear();
    }

    private void update(List<MediaController> controllers) {
        Set<MediaSession.Token> present = new HashSet<>();
        if (controllers != null) {
            for (MediaController c : controllers) {
                if (!YOUTUBE.equals(c.getPackageName())) continue;
                present.add(c.getSessionToken());
                if (!trackers.containsKey(c.getSessionToken())) trackers.put(c.getSessionToken(), new Tracker(this, c));
            }
        }
        Iterator<Map.Entry<MediaSession.Token, Tracker>> it = trackers.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<MediaSession.Token, Tracker> e = it.next();
            if (!present.contains(e.getKey())) {
                e.getValue().close();
                it.remove();
            }
        }
    }

    /** Turns one media session's callbacks into stretches of playback. */
    static final class Tracker extends MediaController.Callback {

        private static final double MIN_SECONDS = 5;

        private final Context context;
        private final MediaController controller;
        private String title;
        private String channel;
        private long durationMs;
        private boolean playing;
        private long startedAt;
        private double startPosition;
        private double lastPosition;

        Tracker(Context context, MediaController controller) {
            this.context = context.getApplicationContext();
            this.controller = controller;
            controller.registerCallback(this, new Handler(Looper.getMainLooper()));
            onMetadataChanged(controller.getMetadata());
            onPlaybackStateChanged(controller.getPlaybackState());
        }

        @Override
        public void onMetadataChanged(MediaMetadata metadata) {
            if (metadata == null) return;
            String newTitle = metadata.getString(MediaMetadata.METADATA_KEY_TITLE);
            if (newTitle == null || newTitle.equals(title)) return;
            // A different video: close the previous one's stretch first.
            if (playing) finish(lastPosition);
            title = newTitle;
            channel = firstOf(
                metadata.getString(MediaMetadata.METADATA_KEY_ARTIST),
                metadata.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST),
                metadata.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
            );
            durationMs = metadata.getLong(MediaMetadata.METADATA_KEY_DURATION);
            if (playing) start(position(controller.getPlaybackState()));
        }

        @Override
        public void onPlaybackStateChanged(PlaybackState state) {
            if (state == null) return;
            double pos = position(state);
            boolean nowPlaying = state.getState() == PlaybackState.STATE_PLAYING;
            if (nowPlaying && !playing) {
                playing = true;
                start(pos);
            } else if (!nowPlaying && playing) {
                finish(pos);
                playing = false;
            }
            lastPosition = pos;
        }

        @Override
        public void onSessionDestroyed() {
            close();
        }

        void close() {
            if (playing) finish(position(controller.getPlaybackState()));
            playing = false;
            controller.unregisterCallback(this);
        }

        private void start(double pos) {
            startedAt = System.currentTimeMillis();
            startPosition = pos;
        }

        private void finish(double pos) {
            long endedAt = System.currentTimeMillis();
            double watched = (endedAt - startedAt) / 1000.0;
            if (title == null || startedAt == 0 || watched < MIN_SECONDS) return;
            JSONObject w = new JSONObject();
            try {
                w.put("title", title);
                w.put("channel", channel == null ? "" : channel);
                w.put("durationSec", Math.round(durationMs / 1000.0));
                w.put("startedAt", startedAt);
                w.put("endedAt", endedAt);
                w.put("watchedSec", Math.round(watched));
                w.put("startPositionSec", Math.round(startPosition));
                w.put("endPositionSec", Math.round(pos));
            } catch (JSONException e) {
                return;
            }
            WatchQueue.add(context, w);
            startedAt = 0;
        }

        private double position(PlaybackState state) {
            if (state == null) return lastPosition;
            long ms = state.getPosition();
            if (state.getState() == PlaybackState.STATE_PLAYING) {
                ms += (long) ((SystemClock.elapsedRealtime() - state.getLastPositionUpdateTime()) * state.getPlaybackSpeed());
            }
            if (durationMs > 0) ms = Math.min(ms, durationMs);
            return Math.max(0, ms / 1000.0);
        }

        private static String firstOf(String... values) {
            for (String v : values) if (v != null && !v.isEmpty()) return v;
            return null;
        }
    }
}
