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

if (changed) {
  fs.writeFileSync(targetPath, source, 'utf8');
  console.log('[patch-social-login] Applied Android GoogleProvider.java patches');
}
