package io.github.andoryu07.iytdb;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Stretches of YouTube app playback waiting for the web app to pick them up. */
final class WatchQueue {

    private static final String PREFS = "iytdb";
    private static final String KEY = "watches";
    private static final int MAX = 2000;

    private WatchQueue() {}

    static synchronized void add(Context context, JSONObject watch) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray all = read(prefs);
        all.put(watch);
        while (all.length() > MAX) all.remove(0);
        prefs.edit().putString(KEY, all.toString()).apply();
    }

    static synchronized JSONArray drain(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray all = read(prefs);
        prefs.edit().remove(KEY).apply();
        return all;
    }

    private static JSONArray read(SharedPreferences prefs) {
        try {
            return new JSONArray(prefs.getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
