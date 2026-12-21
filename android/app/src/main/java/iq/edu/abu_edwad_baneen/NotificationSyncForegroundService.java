package iq.edu.abu_edwad_baneen;

import android.Manifest;
import android.app.ForegroundServiceStartNotAllowedException;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Persistent native Android foreground monitoring service (dataSync).
 * Ensures closed-app popup notifications arrive reliably on Xiaomi MIUI / HyperOS, Samsung,
 * Oppo, and Huawei phones where Doze/JobScheduler are suspended after swiping the app away.
 */
public class NotificationSyncForegroundService extends Service {

    public static final String CHANNEL_MONITOR = "mutafawiqat_bg_monitor_v1";
    public static final int FOREGROUND_NOTIFICATION_ID = 94001;
    private static final long POLL_INTERVAL_SECONDS = 30L;
    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);

    private ScheduledExecutorService scheduler;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;

    public static boolean isRunning() {
        return RUNNING.get();
    }

    public static boolean hasActiveBackgroundSession(Context context) {
        if (context == null) return false;
        SharedPreferences prefs = context.getSharedPreferences(
            NativeUpdaterPlugin.BG_PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String refreshToken = prefs.getString(NativeUpdaterPlugin.PREF_REFRESH_TOKEN, "").trim();
        String studentId = prefs.getString(NativeUpdaterPlugin.PREF_STUDENT_ID, "").trim();
        String adminId = prefs.getString(NativeUpdaterPlugin.PREF_ADMIN_ID, "").trim();
        return !refreshToken.isEmpty() && (!studentId.isEmpty() || !adminId.isEmpty());
    }

    public static boolean startSafely(Context context, boolean fromForeground) {
        if (context == null) return false;
        Context appContext = context.getApplicationContext();
        if (!hasActiveBackgroundSession(appContext)) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            int perm = ContextCompat.checkSelfPermission(
                appContext,
                Manifest.permission.POST_NOTIFICATIONS
            );
            if (perm != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        if (!fromForeground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            boolean ignoringBattery =
                pm != null && pm.isIgnoringBatteryOptimizations(appContext.getPackageName());
            if (!ignoringBattery) {
                return false;
            }
        }
        try {
            Intent intent = new Intent(appContext, NotificationSyncForegroundService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(appContext, intent);
            } else {
                appContext.startService(intent);
            }
            return true;
        } catch (Throwable ex) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                ex instanceof ForegroundServiceStartNotAllowedException) {
                return false;
            }
            return false;
        }
    }

    public static void stop(Context context) {
        if (context == null) return;
        try {
            Context appContext = context.getApplicationContext();
            appContext.stopService(new Intent(appContext, NotificationSyncForegroundService.class));
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        RUNNING.set(true);
        ensureForegroundStarted();
        startPollingLoop();
        registerNetworkWakeup();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureForegroundStarted();
        if (!hasActiveBackgroundSession(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        try {
            Context appContext = getApplicationContext();
            BackgroundSyncAlarmReceiver.scheduleNext(appContext, 3_000L);
            BackgroundSyncJobService.schedulePeriodic(appContext);
        } catch (Throwable ignored) {
        }
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        RUNNING.set(false);
        unregisterNetworkWakeup();
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        super.onDestroy();
    }

    private void ensureForegroundStarted() {
        try {
            Context ctx = getApplicationContext();
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_MONITOR,
                    "مراقب الإشعارات الفورية",
                    NotificationManager.IMPORTANCE_MIN
                );
                channel.setDescription("يحافظ على وصول إشعارات الدرجات والتبليغات أثناء إغلاق التطبيق");
                channel.setShowBadge(false);
                channel.enableLights(false);
                channel.enableVibration(false);
                channel.setSound(null, null);
                channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                nm.createNotificationChannel(channel);
            }

            Intent launchIntent = new Intent(ctx, MainActivity.class);
            launchIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_CLEAR_TOP |
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(ctx, FOREGROUND_NOTIFICATION_ID, launchIntent, piFlags);

            Notification notification = new NotificationCompat.Builder(ctx, CHANNEL_MONITOR)
                .setSmallIcon(R.drawable.ic_stat_notification)
                .setContentTitle("بوابة المتفوقات — التنبيهات نشطة")
                .setContentText("متصل لاستقبال الدرجات والتبليغات والتحديثات عند إغلاق التطبيق")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setOngoing(true)
                .setSilent(true)
                .setShowWhen(false)
                .setContentIntent(pi)
                .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    FOREGROUND_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                );
            } else {
                startForeground(FOREGROUND_NOTIFICATION_ID, notification);
            }
        } catch (Throwable ignored) {
        }
    }

    private void startPollingLoop() {
        if (scheduler != null && !scheduler.isShutdown()) {
            return;
        }
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleWithFixedDelay(
            () -> {
                try {
                    if (!hasActiveBackgroundSession(getApplicationContext())) {
                        stopSelf();
                        return;
                    }
                    BackgroundSyncJobService.runSyncCycle(getApplicationContext());
                } catch (Throwable ignored) {
                }
            },
            15L,
            POLL_INTERVAL_SECONDS,
            TimeUnit.SECONDS
        );
    }

    private void registerNetworkWakeup() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        try {
            connectivityManager =
                (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager == null) return;
            NetworkRequest req = new NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(@NonNull Network network) {
                    if (scheduler != null && !scheduler.isShutdown()) {
                        scheduler.execute(() -> {
                            try {
                                BackgroundSyncJobService.runSyncCycle(getApplicationContext());
                            } catch (Throwable ignored) {
                            }
                        });
                    }
                }
            };
            connectivityManager.registerNetworkCallback(req, networkCallback);
        } catch (Throwable ignored) {
        }
    }

    private void unregisterNetworkWakeup() {
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Throwable ignored) {
            }
        }
        networkCallback = null;
        connectivityManager = null;
    }
}
