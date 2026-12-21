package iq.edu.abu_edwad_baneen;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

/**
 * Reliable Jetpack WorkManager periodic worker without any sticky foreground notification.
 * Runs cleanly in the background on Android (including MIUI/HyperOS, Samsung, Pixel)
 * across process kills and device reboots whenever network connectivity is available.
 */
public class BackgroundSyncWorker extends Worker {

    private static final String UNIQUE_WORK_NAME = "mutafawiqat_periodic_sync_v1";

    public BackgroundSyncWorker(@NonNull Context context, @NonNull WorkerParameters workerParams) {
        super(context, workerParams);
    }

    public static void schedulePeriodic(Context context) {
        if (context == null) return;
        try {
            Context appContext = context.getApplicationContext();
            Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();

            PeriodicWorkRequest workRequest = new PeriodicWorkRequest.Builder(
                BackgroundSyncWorker.class,
                15L,
                TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .build();

            WorkManager.getInstance(appContext).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                workRequest
            );
        } catch (Throwable ignored) {
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        Context appContext = getApplicationContext();
        try {
            BackgroundSyncJobService.runSyncCycle(appContext);
            BackgroundSyncAlarmReceiver.scheduleNext(
                appContext,
                BackgroundSyncAlarmReceiver.getPreferredIntervalMs(appContext)
            );
            return Result.success();
        } catch (Throwable ignored) {
            return Result.retry();
        }
    }
}
