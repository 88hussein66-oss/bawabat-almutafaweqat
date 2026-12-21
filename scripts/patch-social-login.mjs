import fs from 'node:fs';
import path from 'node:path';

const targetPath = path.resolve(
  process.cwd(),
  'node_modules/@capgo/capacitor-social-login/android/src/main/java/ee/forgr/capacitor/social/login/GoogleProvider.java'
);

if (!fs.existsSync(targetPath)) {
  process.exit(0);
}

let source = fs.readFileSync(targetPath, 'utf8');
let changed = false;

const activityContextNeedle =
  '        credentialManager.getCredentialAsync(\n' +
  '            context,\n' +
  '            filteredRequest,';
const activityContextReplacement =
  '        // PATCHED_ACTIVITY_CREDENTIAL_CONTEXT\n' +
  '        credentialManager.getCredentialAsync(\n' +
  '            activity,\n' +
  '            filteredRequest,';

if (!source.includes('// PATCHED_ACTIVITY_CREDENTIAL_CONTEXT') && source.includes(activityContextNeedle)) {
  source = source.replace(activityContextNeedle, activityContextReplacement);
  changed = true;
}

const marker = '// PATCHED_DIRECT_ID_TOKEN';

const needle =
  '                    GoogleIdTokenCredential googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.getData());\n' +
  '                    ListenableFuture<AuthorizationResult> future = getAuthorizationResult(forceRefreshToken);';

const replacement =
  '                    GoogleIdTokenCredential googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.getData());\n' +
  '                    ' + marker + '\n' +
  '                    String idTokenValue = googleIdTokenCredential.getIdToken();\n' +
  '                    if (\n' +
  '                        GoogleProvider.this.mode == GoogleProviderLoginType.ONLINE &&\n' +
  '                        idTokenValue != null &&\n' +
  '                        !idTokenValue.isEmpty() &&\n' +
  '                        (this.scopes == null || this.scopes.length <= 3)\n' +
  '                    ) {\n' +
  '                        resultObj.put("accessToken", JSONObject.NULL);\n' +
  '                        resultObj.put("profile", user);\n' +
  '                        resultObj.put("idToken", idTokenValue);\n' +
  '                        resultObj.put("responseType", "online");\n' +
  '                        response.put("result", resultObj);\n' +
  '                        persistState(idTokenValue, null);\n' +
  '                        call.resolve(response);\n' +
  '                        return;\n' +
  '                    }\n' +
  '                    ListenableFuture<AuthorizationResult> future = getAuthorizationResult(forceRefreshToken);';

if (!source.includes(marker)) {
  if (!source.includes(needle)) {
    console.warn('[patch-social-login] Expected snippet not found in GoogleProvider.java; skipping idToken fast-path.');
  } else {
    source = source.replace(needle, replacement);
    changed = true;
  }
}

const standardFallbackMarker = '// PATCHED_STANDARD_TO_BOTTOM_FALLBACK';
const standardFallbackNeedle =
  '            } else {\n' +
  '                // If it\'s already standard UI, provide more detailed error message\n' +
  '                if (filterByAuthorizedAccountsValue) {';
const standardFallbackReplacement =
  '            } else {\n' +
  '                ' + standardFallbackMarker + '\n' +
  '                boolean alreadyRetriedBottom = false;\n' +
  '                try {\n' +
  '                    alreadyRetriedBottom = options.has("__retriedBottom") && options.getBoolean("__retriedBottom");\n' +
  '                } catch (JSONException ignored) {}\n' +
  '                if (!alreadyRetriedBottom) {\n' +
  '                    try {\n' +
  '                        options.put("style", "bottom");\n' +
  '                        options.put("filterByAuthorizedAccounts", false);\n' +
  '                        options.put("forcePrompt", true);\n' +
  '                        options.put("__retriedBottom", true);\n' +
  '                        call.getData().put("options", options);\n' +
  '                        login(call, config);\n' +
  '                        return;\n' +
  '                    } catch (JSONException ignored) {}\n' +
  '                }\n' +
  '                // If it\'s already standard UI, provide more detailed error message\n' +
  '                if (filterByAuthorizedAccountsValue) {';

if (!source.includes(standardFallbackMarker)) {
  if (!source.includes(standardFallbackNeedle)) {
    console.warn('[patch-social-login] Expected NoCredential standard branch not found in GoogleProvider.java; skipping fallback.');
  } else {
    source = source.replace(standardFallbackNeedle, standardFallbackReplacement);
    changed = true;
  }
}

if (changed) {
  fs.writeFileSync(targetPath, source, 'utf8');
  console.log('[patch-social-login] Applied Android GoogleProvider.java patches');
}

const pushPluginPath = path.resolve(
  process.cwd(),
  'node_modules/@capacitor/push-notifications/android/src/main/java/com/capacitorjs/plugins/pushnotifications/PushNotificationsPlugin.java'
);

if (fs.existsSync(pushPluginPath)) {
  let pushSource = fs.readFileSync(pushPluginPath, 'utf8');
  const pushMarker = '// PATCHED_SAFE_FIREBASE_GUARD';
  const pushRegisterNeedle =
    '    @PluginMethod\n' +
    '    public void register(PluginCall call) {\n' +
    '        FirebaseMessaging.getInstance().setAutoInitEnabled(true);\n' +
    '        FirebaseMessaging\n' +
    '            .getInstance()\n' +
    '            .getToken()\n' +
    '            .addOnCompleteListener(\n' +
    '                task -> {\n' +
    '                    if (!task.isSuccessful()) {\n' +
    '                        sendError(task.getException().getLocalizedMessage());\n' +
    '                        return;\n' +
    '                    }\n' +
    '                    sendToken(task.getResult());\n' +
    '                }\n' +
    '            );\n' +
    '        call.resolve();\n' +
    '    }\n' +
    '\n' +
    '    @PluginMethod\n' +
    '    public void unregister(PluginCall call) {\n' +
    '        FirebaseMessaging.getInstance().setAutoInitEnabled(false);\n' +
    '        FirebaseMessaging.getInstance().deleteToken();\n' +
    '        call.resolve();\n' +
    '    }';

  const pushRegisterReplacement =
    '    @PluginMethod\n' +
    '    public void register(PluginCall call) {\n' +
    '        ' + pushMarker + '\n' +
    '        try {\n' +
    '            Context ctx = getContext();\n' +
    '            int googleAppId = ctx != null ? ctx.getResources().getIdentifier("google_app_id", "string", ctx.getPackageName()) : 0;\n' +
    '            if (googleAppId == 0) {\n' +
    '                sendError("Push messaging is not configured for this build.");\n' +
    '                call.resolve();\n' +
    '                return;\n' +
    '            }\n' +
    '            FirebaseMessaging.getInstance().setAutoInitEnabled(true);\n' +
    '            FirebaseMessaging\n' +
    '                .getInstance()\n' +
    '                .getToken()\n' +
    '                .addOnCompleteListener(\n' +
    '                    task -> {\n' +
    '                        if (!task.isSuccessful()) {\n' +
    '                            Exception ex = task.getException();\n' +
    '                            sendError(ex != null && ex.getLocalizedMessage() != null ? ex.getLocalizedMessage() : "FCM token registration failed");\n' +
    '                            return;\n' +
    '                        }\n' +
    '                        sendToken(task.getResult());\n' +
    '                    }\n' +
    '                );\n' +
    '        } catch (Throwable t) {\n' +
    '            sendError(t.getLocalizedMessage() != null ? t.getLocalizedMessage() : "FCM unavailable");\n' +
    '        }\n' +
    '        call.resolve();\n' +
    '    }\n' +
    '\n' +
    '    @PluginMethod\n' +
    '    public void unregister(PluginCall call) {\n' +
    '        try {\n' +
    '            Context ctx = getContext();\n' +
    '            int googleAppId = ctx != null ? ctx.getResources().getIdentifier("google_app_id", "string", ctx.getPackageName()) : 0;\n' +
    '            if (googleAppId != 0) {\n' +
    '                FirebaseMessaging.getInstance().setAutoInitEnabled(false);\n' +
    '                FirebaseMessaging.getInstance().deleteToken();\n' +
    '            }\n' +
    '        } catch (Throwable ignored) {\n' +
    '        }\n' +
    '        call.resolve();\n' +
    '    }';

  if (!pushSource.includes(pushMarker) && pushSource.includes(pushRegisterNeedle)) {
    pushSource = pushSource.replace(pushRegisterNeedle, pushRegisterReplacement);
    fs.writeFileSync(pushPluginPath, pushSource, 'utf8');
    console.log('[patch-social-login] Applied Android PushNotificationsPlugin.java safe FCM guard');
  }
}


