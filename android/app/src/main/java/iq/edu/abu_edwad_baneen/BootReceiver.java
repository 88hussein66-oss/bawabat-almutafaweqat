package iq.edu.abu_edwad_baneen;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Re-registers periodic background sync after device reboot or app update.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            "android.intent.action.QUICKBOOT_POWERON".equals(action)
        ) {
            BackgroundSyncJobService.cancelStickyMonitorNotification(context);
            BackgroundSyncJobService.schedulePeriodic(context);
            BackgroundSyncWorker.schedulePeriodic(context);
            BackgroundSyncAlarmReceiver.scheduleNext(context, 15_000L);
        }
    }
}
