package iq.edu.abu_edwad_baneen;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.util.Log;

/**
 * Handles Android PackageInstaller session commit callbacks for in-place APK upgrades.
 * Launches the system "Update" confirmation dialog on STATUS_PENDING_USER_ACTION and notifies
 * NativeUpdaterPlugin so the UI always displays clear progress/error feedback.
 */
public class UpdateInstallReceiver extends BroadcastReceiver {
    private static final String TAG = "UpdateInstallReceiver";
    public static final String ACTION_INSTALL_RESULT = "iq.edu.abu_edwad_baneen.ACTION_INSTALL_RESULT";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmIntent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirmIntent != null) {
                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    context.startActivity(confirmIntent);
                    NativeUpdaterPlugin.notifyInstallResultFromReceiver("ready_to_install", null);
                } catch (Throwable ex) {
                    Log.w(TAG, "Failed to start PackageInstaller confirm intent", ex);
                    NativeUpdaterPlugin.notifyInstallResultFromReceiver(
                        "error",
                        "تعذر فتح نافذة التحديث التلقائي، يرجى المحاولة مرة أخرى."
                    );
                }
            }
            return;
        }

        if (status == PackageInstaller.STATUS_SUCCESS) {
            NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(BackgroundSyncJobService.UPDATE_NOTIFICATION_ID);
            }
            NativeUpdaterPlugin.notifyInstallResultFromReceiver("installed", null);
            return;
        }

        if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            NativeUpdaterPlugin.notifyInstallResultFromReceiver("canceled", null);
            return;
        }

        if (status == PackageInstaller.STATUS_FAILURE_CONFLICT) {
            String conflictMsg =
                "تعذر التحديث المباشر لأن حزمة التحديث موقّعة بمفتاح مختلف عن النسخة المثبتة حالياً (تعارض الحزم).";
            Log.w(TAG, "PackageInstaller signature conflict msg=" + message);
            NativeUpdaterPlugin.notifyInstallResultFromReceiver("signature_conflict", conflictMsg);
            return;
        }

        String arabicError;
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                arabicError = "حزمة التحديث غير متوافقة مع إصدار نظام الجهاز الحالي.";
                break;
            case PackageInstaller.STATUS_FAILURE_INVALID:
                arabicError = "ملف حزمة التحديث تالف أو غير صالح للتثبيت.";
                break;
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                arabicError = "لا توجد مساحة تخزين كافية في الجهاز لإتمام التحديث.";
                break;
            default:
                arabicError = message != null && !message.trim().isEmpty()
                    ? "تعذر إتمام التحديث المباشر (" + status + ")."
                    : "تعذر إتمام التحديث المباشر، يرجى المحاولة مرة أخرى.";
                break;
        }
        Log.w(TAG, "PackageInstaller failed status=" + status + " msg=" + message);
        NativeUpdaterPlugin.notifyInstallResultFromReceiver("error", arabicError);
    }
}
