package io.github.andoryu07.iytdb;

import android.content.Intent;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** Bridge between the web app and Android: shared links and YouTube app tracking. */
@CapacitorPlugin(name = "Iytdb")
public class IytdbPlugin extends Plugin {

    private static IytdbPlugin instance;
    private static String pendingShare;

    @Override
    public void load() {
        instance = this;
    }

    /** Called by MainActivity when a link is shared to the app. */
    static void onShared(String text) {
        IytdbPlugin plugin = instance;
        if (plugin != null && plugin.hasListeners("share")) {
            JSObject event = new JSObject();
            event.put("text", text);
            plugin.notifyListeners("share", event);
        } else {
            pendingShare = text;
        }
    }

    @PluginMethod
    public void getSharedText(PluginCall call) {
        JSObject result = new JSObject();
        result.put("text", pendingShare);
        pendingShare = null;
        call.resolve(result);
    }

    @PluginMethod
    public void hasNotificationAccess(PluginCall call) {
        boolean granted = NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName());
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    /** Returns (and forgets) what the YouTube app played since the last call. */
    @PluginMethod
    public void drainWatches(PluginCall call) {
        JSONArray watches = WatchQueue.drain(getContext());
        JSObject result = new JSObject();
        result.put("watches", watches);
        call.resolve(result);
    }
}
