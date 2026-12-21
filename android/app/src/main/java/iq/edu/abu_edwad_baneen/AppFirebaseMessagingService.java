package iq.edu.abu_edwad_baneen;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Handles instant FCM push messages (when ANDROID_GOOGLE_SERVICES_JSON is configured),
 * forwards tokens/events to Capacitor PushNotifications, and posts swipeable heads-up alerts
 * even when the app is closed or receives data-only payloads.
 */
public class AppFirebaseMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        try {
            PushNotificationsPlugin.onNewToken(token);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        try {
            PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
        } catch (Throwable ignored) {
        }

        try {
            Map<String, String> data = remoteMessage.getData();
            String syncOnly = data != null ? data.get("syncOnly") : null;
            if ("true".equalsIgnoreCase(syncOnly) || "1".equals(syncOnly)) {
                BackgroundSyncJobService.runSyncCycle(getApplicationContext());
                return;
            }

            RemoteMessage.Notification notif = remoteMessage.getNotification();
            String title = notif != null && notif.getTitle() != null
                ? notif.getTitle().trim()
                : (data != null && data.get("title") != null ? data.get("title").trim() : "");
            String body = notif != null && notif.getBody() != null
                ? notif.getBody().trim()
                : (data != null && data.get("body") != null
                    ? data.get("body").trim()
                    : (data != null && data.get("message") != null ? data.get("message").trim() : ""));

            if (title.isEmpty() && body.isEmpty()) {
                BackgroundSyncJobService.runSyncCycle(getApplicationContext());
                return;
            }

            String alertType = data != null && data.get("alertType") != null
                ? data.get("alertType").trim()
                : "notice";
            String targetTab = data != null && data.get("targetTab") != null
                ? data.get("targetTab").trim()
                : "notices";
            String action = data != null && data.get("action") != null
                ? data.get("action").trim()
                : ("update".equals(alertType) ? "open_update" : null);

            boolean isUpdate = "update".equals(alertType) || "open_update".equals(action);
            String channelId = isUpdate
                ? BackgroundSyncJobService.CHANNEL_UPDATES
                : BackgroundSyncJobService.CHANNEL_ALERTS;
            String channelName = isUpdate ? "تحديثات التطبيق" : "تنبيهات بوابة المتفوقات";
            int notifId = isUpdate
                ? BackgroundSyncJobService.UPDATE_NOTIFICATION_ID
                : 96000 + Math.abs((title + "|" + body + "|" + System.currentTimeMillis()).hashCode() % 10000);

            BackgroundSyncJobService.postSystemNotification(
                getApplicationContext(),
                channelId,
                channelName,
                notifId,
                title.isEmpty() ? "بوابة المتفوقات" : title,
                body,
                isUpdate ? null : targetTab,
                action,
                true
            );
        } catch (Throwable ignored) {
        }
    }
}
