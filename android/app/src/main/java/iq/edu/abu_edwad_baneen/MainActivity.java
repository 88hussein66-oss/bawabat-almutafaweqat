package iq.edu.abu_edwad_baneen;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    private static String pendingTargetTab = "";
    private static String pendingAction = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        captureLaunchExtras(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureLaunchExtras(intent);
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
    public void onStop() {
        super.onStop();
        try {
            BackgroundSyncJobService.schedulePeriodic(getApplicationContext());
            BackgroundSyncAlarmReceiver.scheduleNext(getApplicationContext(), 45_000L);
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
