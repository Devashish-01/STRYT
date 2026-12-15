package in.stryt.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Must match android.notification.channel_id sent by the send-push edge
    // function (supabase/functions/send-push/index.ts).
    private static final String CHANNEL_ID = "stryt_default";
    // Sound-free sibling, used when the recipient has "Silent notifications" on
    // or is inside their quiet hours. A separate channel is required rather
    // than just omitting `sound` in the payload: on API 26+ the OS takes sound
    // and importance from the CHANNEL and ignores per-message values, so
    // per-notification silencing is impossible without a second channel.
    private static final String SILENT_CHANNEL_ID = "stryt_silent";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Must run before super.onCreate() — that's when Capacitor's Bridge
        // collects registered plugins.
        registerPlugin(BatteryOptimizationPlugin.class);
        registerPlugin(NotificationChannelSettingsPlugin.class);
        super.onCreate(savedInstanceState);
        lockTextSize();
        createNotificationChannels();
    }

    // The WebView scales every font size by the phone's Settings > Display > Font size (up to ~130%), but the
    // layout's boxes are sized in px and don't grow with it: at "Largest", the console's bottom nav pushed its
    // Profile tab off the screen and header buttons ran off the edge (GAPS_LOG #25). The owner chose to keep text
    // at the size the layout is designed for. A font-scale change recreates the activity, so this runs again.
    private void lockTextSize() {
        if (getBridge() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.getSettings().setTextZoom(100);
        }
    }

    // On Android 8+ (API 26+) a notification targeting a channel that does not
    // exist is silently dropped by the OS. Create the channels before any push
    // can arrive. Creating an existing channel is a no-op, so this is idempotent.
    //
    // NOTE: channels are immutable once created on a device — importance and
    // sound can't be changed by app code afterwards, only by the user in system
    // settings or by a reinstall. Get these right the first time.
    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) {
                return;
            }

            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "STRYT Notifications",
                    NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);

            NotificationChannel silent = new NotificationChannel(
                    SILENT_CHANNEL_ID,
                    "Quiet notifications",
                    NotificationManager.IMPORTANCE_LOW);
            silent.setSound(null, null);
            silent.enableVibration(false);
            silent.setDescription("Delivered without sound — used for silent mode and quiet hours.");
            manager.createNotificationChannel(silent);
        }
    }
}
