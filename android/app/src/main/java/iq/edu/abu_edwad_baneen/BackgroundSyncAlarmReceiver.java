package iq.edu.abu_edwad_baneen;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Reliable AlarmManager wake-up receiver for Android devices (including Xiaomi MIUI, Samsung,
 * Oppo, Huawei) where JobScheduler periodic jobs are delayed or suspended after swiping the app away.
 * Uses setAndAllowWhileIdle with a short chaining interval and a bounded partial wake lock.
 */
public class BackgroundSyncAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_BG_SYNC = "iq.edu.abu_edwad_baneen.ACTION_BG_SYNC";
    private static final int REQUEST_CODE = 94015;
    private static final long DEFAULT_INTERVAL_MS = 2L * 60L * 1000L; // 2 minutes
    private static final ExecutorService ALARM_EXECUTOR = Executors.newSingleThreadExecutor();

    public static void scheduleNext(Context context, long delayMs) {
        if (context == null) return;
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            long safeDelay = Math.max(15_000L, delayMs);
            long triggerAt = SystemClock.elapsedRealtime() + safeDelay;

            Intent intent = new Intent(context, BackgroundSyncAlarmReceiver.class);
            intent.setAction(ACTION_BG_SYNC);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        final Context appContext = context.getApplicationContext();
        final PendingResult pendingResult = goAsync();

        // Always chain the next wake-up even if this cycle finishes early or encounters an error
        scheduleNext(appContext, DEFAULT_INTERVAL_MS);

        ALARM_EXECUTOR.execute(() -> {
            PowerManager.WakeLock wakeLock = null;
            try {
                PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "mutafawiqat:bg_sync"
                    );
                    wakeLock.setReferenceCounted(false);
                    wakeLock.acquire(25_000L);
                }
                BackgroundSyncJobService.runSyncCycle(appContext);
            } catch (Throwable ignored) {
            } finally {
                if (wakeLock != null && wakeLock.isHeld()) {
                    try {
                        wakeLock.release();
                    } catch (Throwable ignored) {
                    }
                }
                try {
                    pendingResult.finish();
                } catch (Throwable ignored) {
                }
            }
        });
    }
}
