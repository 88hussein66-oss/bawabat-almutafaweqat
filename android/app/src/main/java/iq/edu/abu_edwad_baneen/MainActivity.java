package iq.edu.abu_edwad_baneen;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    private static final int REQ_POST_NOTIFICATIONS = 94055;
    private static String pendingTargetTab = "";
    private static String pendingAction = "";
    private boolean promptedNotificationsThisLaunch = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        captureLaunchExtras(getIntent());
        configureNativeWebView();
        BackgroundSyncJobService.cancelStickyMonitorNotification(getApplicationContext());
        BackgroundSyncJobService.ensureAlertChannelsCreated(getApplicationContext());
        BackgroundSyncJobService.clearDeliveredNotifications(getApplicationContext());
        ensureStartupNotificationPermission();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureLaunchExtras(intent);
    }

    private void configureNativeWebView() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setHapticFeedbackEnabled(true);
            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setSupportZoom(false);
                settings.setBuiltInZoomControls(false);
                settings.setDisplayZoomControls(false);
                //noinspection deprecation
                settings.setSaveFormData(false);
            }
        } catch (Throwable ignored) {
        }
    }

    private void ensureStartupNotificationPermission() {
        if (promptedNotificationsThisLaunch) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            int perm = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            );
            if (perm != PackageManager.PERMISSION_GRANTED) {
                promptedNotificationsThisLaunch = true;
                ActivityCompat.requestPermissions(
                    this,
                    new String[] {Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        String[] permissions,
        int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            try {
                BackgroundSyncJobService.cancelStickyMonitorNotification(getApplicationContext());
                BackgroundSyncJobService.ensureAlertChannelsCreated(getApplicationContext());
            } catch (Throwable ignored) {
            }
        }
    }

    private static synchronized void captureLaunchExtras(Intent intent) {
        if (intent == null) {
            return;
        }
        String tab = intent.getStringExtra("targetTab");
        String action = intent.getStringExtra("action");
        if (tab != null && !tab.trim().isEmpty()) {
            pendingTargetTab = tab.trim();
        }
        if (action != null && !action.trim().isEmpty()) {
            pendingAction = action.trim();
        }
    }

    public static synchronized JSObject consumePendingLaunchAction() {
        JSObject result = new JSObject();
        result.put("targetTab", pendingTargetTab != null ? pendingTargetTab : "");
        result.put("action", pendingAction != null ? pendingAction : "");
        pendingTargetTab = "";
        pendingAction = "";
        return result;
    }

    @Override
    public void onStart() {
        super.onStart();
        try {
            BackgroundSyncJobService.cancelStickyMonitorNotification(getApplicationContext());
            BackgroundSyncJobService.clearDeliveredNotifications(getApplicationContext());
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            BackgroundSyncJobService.cancelStickyMonitorNotification(getApplicationContext());
            BackgroundSyncJobService.clearDeliveredNotifications(getApplicationContext());
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        try {
            BackgroundSyncJobService.schedulePeriodic(getApplicationContext());
            BackgroundSyncWorker.schedulePeriodic(getApplicationContext());
            BackgroundSyncAlarmReceiver.scheduleNext(getApplicationContext(), 15_000L);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (
            requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN &&
            requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX
        ) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle == null) {
                Log.i("Google Activity Result", "SocialLogin login handle is null");
                return;
            }
            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("Google Activity Result", "SocialLogin plugin instance is not SocialLoginPlugin");
                return;
            }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
