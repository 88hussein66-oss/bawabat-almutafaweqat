import fs from 'node:fs';
import path from 'node:path';

const targetPath = path.resolve(
  process.cwd(),
  'node_modules/@capgo/capacitor-social-login/android/src/main/java/ee/forgr/capacitor/social/login/GoogleProvider.java'
);

if (!fs.existsSync(targetPath)) {
  process.exit(0);
}

const source = fs.readFileSync(targetPath, 'utf8');
const marker = '// PATCHED_DIRECT_ID_TOKEN';

if (source.includes(marker)) {
  process.exit(0);
}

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

if (!source.includes(needle)) {
  console.warn('[patch-social-login] Expected snippet not found in GoogleProvider.java; skipping.');
  process.exit(0);
}

fs.writeFileSync(targetPath, source.replace(needle, replacement), 'utf8');
console.log('[patch-social-login] Applied direct idToken fast-path to Android GoogleProvider.java');
