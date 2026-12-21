package iq.edu.abu_edwad_baneen;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.app.Notification;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.io.File;

/**
 * Handles post-upgrade cleanup, high-priority relaunch notification, and safe auto-reopen
 * right after an in-place APK update completes (similar to in-app updaters on Android).
 */
public class PackageReplacedReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "mutafawiqat_updates_v3";
    private static final int NOTIFICATION_ID = 94021;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            return;
        }

        // Remove downloaded APK cache files and stale available-update alerts after upgrade finishes
        try {
            File updatesDir = new File(context.getCacheDir(), "updates");
            if (updatesDir.exists() && updatesDir.isDirectory()) {
                File[] files = updatesDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        if (f != null && f.isFile()) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }
            }
            context
                .getSharedPreferences(NativeUpdaterPlugin.BG_PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .remove(NativeUpdaterPlugin.PREF_LAST_NOTIFIED_UPDATE_CODE)
                .apply();
            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(BackgroundSyncJobService.UPDATE_NOTIFICATION_ID);
            }
            BackgroundSyncJobService.cancelStickyMonitorNotification(context);
            BackgroundSyncJobService.schedulePeriodic(context);
            BackgroundSyncWorker.schedulePeriodic(context);
            BackgroundSyncAlarmReceiver.scheduleNext(context, 15_000L);
        } catch (Throwable ignored) {
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );

        // Post a high-priority heads-up notification so the user can tap to reopen immediately
        // even when Android 10+ restricts background activity launches.
        showUpdatedNotification(context, launchIntent);

        // Attempt direct relaunch where the OS allows it (older Android / exempt contexts)
        try {
            context.startActivity(launchIntent);
        } catch (Throwable ignored) {
        }
    }

    private void showUpdatedNotification(Context context, Intent launchIntent) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                int perm = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                );
                if (perm != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
            }

            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) {
                return;
            }

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            long[] vibratePattern = new long[] {0L, 260L, 140L, 260L};

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "تحديثات التطبيق",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("إشعار اكتمال تحديث بوابة المتفوقات");
                channel.enableVibration(true);
                channel.setVibrationPattern(vibratePattern);
                channel.enableLights(true);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                if (soundUri != null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    channel.setSound(soundUri, attrs);
                }
                manager.createNotificationChannel(channel);
            }

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                NOTIFICATION_ID,
                launchIntent,
                flags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_notification)
                .setContentTitle("تم تحديث بوابة المتفوقات")
                .setContentText("اكتمل تثبيت الإصدار الجديد بنجاح. اضغطي هنا لفتح التطبيق.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setOngoing(false)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setVibrate(vibratePattern)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent);
            if (soundUri != null) {
                builder.setSound(soundUri);
            }

            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (Throwable ignored) {
        }
    }
}
