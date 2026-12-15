package in.stryt.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Read-only inspection of Android OS notification & channel settings plus an intent launcher
 * to let users enable muted channels/permissions without recreating immutable channels.
 */
@CapacitorPlugin(name = "NotificationChannelSettings")
public class NotificationChannelSettingsPlugin extends Plugin {

    private static final String DEFAULT_CHANNEL_ID = "stryt_default";

    @PluginMethod
    public void getDeliveryStatus(PluginCall call) {
        JSObject ret = new JSObject();
        NotificationManagerCompat compat = NotificationManagerCompat.from(getContext());
        boolean appEnabled = compat.areNotificationsEnabled();
        ret.put("appNotificationsEnabled", appEnabled);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getContext().getSystemService(NotificationManager.class);
            NotificationChannel ch = manager != null ? manager.getNotificationChannel(DEFAULT_CHANNEL_ID) : null;
            if (ch != null) {
                int importance = ch.getImportance();
                ret.put("channelExists", true);
                ret.put("channelImportance", importance);
                ret.put("channelBlocked", importance == NotificationManager.IMPORTANCE_NONE);
                ret.put("channelSilent", importance <= NotificationManager.IMPORTANCE_LOW || ch.getSound() == null);
            } else {
                ret.put("channelExists", false);
                ret.put("channelBlocked", false);
                ret.put("channelSilent", false);
            }
        } else {
            ret.put("channelExists", true);
            ret.put("channelBlocked", false);
            ret.put("channelSilent", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                getActivity().startActivity(intent);
            } else {
                Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                details.setData(Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(details);
            }
        } catch (Exception e) {
            try {
                Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                details.setData(Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(details);
            } catch (Exception ignored) {
                // Settings activity unavailable on this host
            }
        }
        call.resolve();
    }
}
