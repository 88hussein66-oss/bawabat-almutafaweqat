package iq.edu.abu_edwad_baneen;

import android.Manifest;
import android.app.AlarmManager;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeUpdater")
public class NativeUpdaterPlugin extends Plugin {

    public static final String BG_PREFS_NAME = "mutafawiqat_bg_prefs";
    public static final String PREF_API_ORIGIN = "apiOrigin";
    public static final String PREF_GITHUB_REPO = "githubRepo";
    public static final String PREF_API_KEY = "apiKey";
    public static final String PREF_PROJECT_ID = "projectId";
    public static final String PREF_DB_ID = "firestoreDatabaseId";
    public static final String PREF_STUDENT_ID = "studentId";
    public static final String PREF_STUDENT_UID = "studentUid";
    public static final String PREF_SCHOOL_ID = "schoolId";
    public static final String PREF_GRADE_LEVEL = "gradeLevel";
    public static final String PREF_SECTION = "section";
    public static final String PREF_REFRESH_TOKEN = "refreshToken";
    public static final String PREF_SNAPSHOT_JSON = "snapshotJson";
    public static final String PREF_ROLE = "role";
    public static final String PREF_ADMIN_ID = "adminId";
    public static final String PREF_ADMIN_SNAPSHOT_JSON = "adminSnapshotJson";
    public static final String PREF_LAST_BG_SYNC_AT = "lastBgSyncAt";
    public static final String PREF_LAST_BG_SYNC_STATUS = "lastBgSyncStatus";
    public static final String PREF_LAST_UPDATE_CHECK_AT = "lastBgUpdateCheckAt";
    public static final String PREF_LAST_NOTIFIED_UPDATE_CODE = "lastBgNotifiedVersionCode";
    public static final String DEFAULT_GITHUB_REPO = "88hussein66-oss/bawabat-almutafaweqat";

    private static final String UPDATES_DIR = "updates";
    private static final String APK_FILENAME = "app-update.apk";
    private static final long MIN_VALID_APK_BYTES = 100L * 1024L;
    private static final int MAX_REDIRECTS = 8;

    private static WeakReference<NativeUpdaterPlugin> activeInstance = new WeakReference<>(null);

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService metadataExecutor = Executors.newCachedThreadPool();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private volatile HttpURLConnection activeDownloadConn = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    static void notifyInstallResultFromReceiver(String stage, String errorMessage) {
        NativeUpdaterPlugin inst = activeInstance.get();
        if (inst == null) return;
        JSObject payload = new JSObject();
        payload.put("stage", stage);
        payload.put("percent", "error".equals(stage) || "canceled".equals(stage) ? 0 : 100);
        payload.put("bytesRead", 0L);
        payload.put("totalBytes", -1L);
        if (errorMessage != null && !errorMessage.trim().isEmpty()) {
            payload.put("message", errorMessage.trim());
        }
        inst.notifyListeners("downloadProgress", payload);
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            String packageName = context.getPackageName();
            int sigFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES)
                : PackageManager.GET_SIGNATURES;
            PackageInfo pInfo = pm.getPackageInfo(packageName, sigFlags);

            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pInfo.getLongVersionCode()
                : pInfo.versionCode;
            String versionName = pInfo.versionName != null ? pInfo.versionName : "1.0.0";
            Set<String> installedCerts = extractSigningCertDigests(pInfo);
            String primaryCertSha256 = installedCerts.isEmpty() ? "" : installedCerts.iterator().next();

            File cachedApk = getTargetApkFile(context);
            boolean cachedReady = false;
            if (isValidApkFile(cachedApk)) {
                ArchiveValidationResult archiveValidation = validateArchiveForInPlaceUpgrade(context, cachedApk);
                if (archiveValidation.errorMessage == null && !archiveValidation.signatureConflict) {
                    cachedReady = true;
                } else if (!archiveValidation.signatureConflict) {
                    // Clean up stale cached APK after upgrade
                    //noinspection ResultOfMethodCallIgnored
                    cachedApk.delete();
                }
            }

            // Ensure stale OS "update available" notifications are cleared if the installed build is up to date
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            long lastNotifiedCode = prefs.getLong(PREF_LAST_NOTIFIED_UPDATE_CODE, -1L);
            if (lastNotifiedCode > 0 && versionCode >= lastNotifiedCode) {
                prefs.edit().remove(PREF_LAST_NOTIFIED_UPDATE_CODE).apply();
                NotificationManager nm =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(BackgroundSyncJobService.UPDATE_NOTIFICATION_ID);
                }
            }

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", versionName);
            ret.put("packageName", packageName);
            ret.put("platform", "android");
            ret.put("canRequestPackageInstalls", canInstallPackages(context));
            ret.put("cachedApkReady", cachedReady);
            ret.put("signingCertSha256", primaryCertSha256);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("تعذر قراءة معلومات التطبيق المثبت.", ex);
        }
    }

    @PluginMethod
    public void fetchLatestRelease(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
        String rawSlug = call.getString("repoSlug");
        if (rawSlug == null || rawSlug.trim().isEmpty()) {
            rawSlug = prefs.getString(PREF_GITHUB_REPO, DEFAULT_GITHUB_REPO);
        }
        String rawOrigin = call.getString("apiOrigin");
        if (rawOrigin == null || rawOrigin.trim().isEmpty()) {
            rawOrigin = prefs.getString(PREF_API_ORIGIN, "");
        }
        final String apiOrigin = normalizeHttpsOrigin(rawOrigin);
        final String repoSlug = normalizeGithubSlug(rawSlug);
        if (repoSlug == null && apiOrigin == null) {
            JSObject empty = new JSObject();
            empty.put("payloadJson", null);
            call.resolve(empty);
            return;
        }

        metadataExecutor.execute(() -> {
            String json = fetchReleasePayloadFromApiOrGithub(apiOrigin, repoSlug, 12000);
            JSObject res = new JSObject();
            res.put("payloadJson", json);
            call.resolve(res);
        });
    }

    public static String normalizeHttpsOrigin(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim().replaceFirst("/+$", "");
        if (!trimmed.toLowerCase().startsWith("https://")) return null;
        try {
            URL u = new URL(trimmed);
            String host = u.getHost() != null ? u.getHost().toLowerCase() : "";
            if (host.isEmpty() || host.equals("localhost") || host.equals("127.0.0.1")) {
                return null;
            }
            return u.getProtocol().toLowerCase() + "://" + u.getAuthority();
        } catch (Exception ignored) {
            return null;
        }
    }

    public static String fetchReleasePayloadFromApiOrGithub(
        String apiOrigin,
        String repoSlug,
        int timeoutMs
    ) {
        String safeOrigin = normalizeHttpsOrigin(apiOrigin);
        if (safeOrigin != null) {
            try {
                String suffix = repoSlug != null && !repoSlug.isEmpty()
                    ? "?repo=" + java.net.URLEncoder.encode(repoSlug, "UTF-8")
                    : "";
                String apiBody = fetchHttpsText(
                    safeOrigin + "/api/app/release/latest" + suffix,
                    "application/json, */*",
                    Math.max(3000, Math.min(15000, timeoutMs))
                );
                if (apiBody != null && apiBody.trim().startsWith("{")) {
                    JSONObject obj = new JSONObject(apiBody.trim());
                    boolean available = !obj.has("available") || obj.optBoolean("available", true);
                    if (available && obj.optLong("versionCode", 0L) >= 1L) {
                        return apiBody.trim();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        return fetchReleasePayloadFromGithub(repoSlug, timeoutMs);
    }

    public static String normalizeGithubSlug(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim()
            .replaceFirst("^https?://(www\\.)?github\\.com/", "")
            .replaceFirst("^/+", "")
            .replaceFirst("/+$", "");
        String[] parts = trimmed.split("/");
        if (parts.length < 2) return null;
        String owner = parts[0].trim();
        String repo = parts[1].trim().replaceFirst("\\.git$", "");
        if (!owner.matches("^[A-Za-z0-9._-]+$") || !repo.matches("^[A-Za-z0-9._-]+$")) {
            return null;
        }
        return owner + "/" + repo;
    }

    public static String fetchReleasePayloadFromGithub(String repoSlug) {
        return fetchReleasePayloadFromGithub(repoSlug, 12000);
    }

    public static String fetchReleasePayloadFromGithub(String repoSlug, int timeoutMs) {
        if (repoSlug == null || repoSlug.isEmpty()) return null;
        int safeTimeout = Math.max(3000, Math.min(20000, timeoutMs));
        String cdnUrl = "https://github.com/" + repoSlug + "/releases/latest/download/app-release.json";
        String body = fetchHttpsText(cdnUrl, "application/json, */*", safeTimeout);
        if (body != null && body.trim().startsWith("{")) {
            return body.trim();
        }
        String apiUrl = "https://api.github.com/repos/" + repoSlug + "/releases/latest";
        String apiBody = fetchHttpsText(apiUrl, "application/vnd.github+json", safeTimeout);
        if (apiBody != null && apiBody.trim().startsWith("{")) {
            return apiBody.trim();
        }
        return null;
    }

    private static String fetchHttpsText(String startUrl, String acceptHeader, int timeoutMs) {
        HttpURLConnection conn = null;
        try {
            String currentUrl = startUrl;
            int redirectCount = 0;
            while (true) {
                URL parsed = new URL(currentUrl);
                if (!"https".equalsIgnoreCase(parsed.getProtocol())) {
                    return null;
                }
                conn = (HttpURLConnection) parsed.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setRequestProperty("Accept", acceptHeader);
                conn.setRequestProperty("User-Agent", "BawabatAlMutafaweqat-Updater/1.0 Android");
                conn.connect();

                int code = conn.getResponseCode();
                if (
                    code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 ||
                    code == 308
                ) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.trim().isEmpty()) {
                        return null;
                    }
                    URL nextUrl = new URL(parsed, location.trim());
                    if (!"https".equalsIgnoreCase(nextUrl.getProtocol())) {
                        return null;
                    }
                    currentUrl = nextUrl.toString();
                    redirectCount += 1;
                    if (redirectCount > MAX_REDIRECTS) {
                        return null;
                    }
                    continue;
                }
                if (code < 200 || code >= 300) {
                    return null;
                }
                try (InputStream is = new BufferedInputStream(conn.getInputStream());
                     ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int read;
                    while ((read = is.read(buf)) != -1) {
                        baos.write(buf, 0, read);
                        if (baos.size() > 512 * 1024) {
                            break;
                        }
                    }
                    return new String(baos.toByteArray(), StandardCharsets.UTF_8);
                }
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelRequested.set(true);
        HttpURLConnection conn = activeDownloadConn;
        if (conn != null) {
            metadataExecutor.execute(() -> {
                try {
                    conn.disconnect();
                } catch (Throwable ignored) {
                }
            });
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String rawUrl = call.getString("url");
        if (rawUrl == null || !rawUrl.trim().toLowerCase().startsWith("https://")) {
            call.reject("رابط حزمة التحديث غير صالح.");
            return;
        }
        final String primaryUrl = rawUrl.trim();
        final String rawFallback = call.getString("fallbackUrl");
        final String fallbackUrl =
            rawFallback != null && rawFallback.trim().toLowerCase().startsWith("https://")
                ? rawFallback.trim()
                : null;

        if (!isDownloading.compareAndSet(false, true)) {
            call.reject("التنزيل قيد التقدم بالفعل.");
            return;
        }
        cancelRequested.set(false);

        downloadExecutor.execute(() -> {
            File tmpFile = null;
            try {
                Context context = getContext();
                File updatesDir = new File(context.getCacheDir(), UPDATES_DIR);
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("تعذر إنشاء مجلد التحديثات.");
                }

                File finalApk = new File(updatesDir, APK_FILENAME);
                tmpFile = new File(updatesDir, APK_FILENAME + ".tmp");
                if (tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }

                emitProgress("connecting", 0, 0L, -1L);

                long downloaded;
                try {
                    downloaded = downloadUrlToFile(primaryUrl, tmpFile);
                } catch (CancellationException canceledEx) {
                    throw canceledEx;
                } catch (Exception primaryErr) {
                    if (cancelRequested.get()) {
                        throw new CancellationException("تم إلغاء التنزيل.");
                    }
                    if (fallbackUrl != null && !fallbackUrl.equals(primaryUrl)) {
                        if (tmpFile.exists()) {
                            //noinspection ResultOfMethodCallIgnored
                            tmpFile.delete();
                        }
                        emitProgress("connecting", 0, 0L, -1L);
                        downloaded = downloadUrlToFile(fallbackUrl, tmpFile);
                    } else {
                        throw primaryErr;
                    }
                }

                if (cancelRequested.get()) {
                    throw new CancellationException("تم إلغاء التنزيل.");
                }

                emitProgress("verifying", 100, downloaded, downloaded);

                if (!isValidApkFile(tmpFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    throw new IllegalStateException("الملف الذي تم تنزيله غير صالح للتثبيت.");
                }

                ArchiveValidationResult validation = validateArchiveForInPlaceUpgrade(context, tmpFile);
                if (validation.signatureConflict) {
                    // Export downloaded APK into public Downloads BEFORE rejecting/uninstalling so the user doesn't lose the package!
                    String conflictFileName = "BawabatAlMutafaweqat-update.apk";
                    boolean savedPublic = copyFileToPublicDownloads(context, tmpFile, conflictFileName);
                    if (finalApk.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        finalApk.delete();
                    }
                    tmpFile.renameTo(finalApk);
                    JSObject conflictRes = new JSObject();
                    conflictRes.put("status", "signature_conflict");
                    conflictRes.put("fileReady", savedPublic);
                    conflictRes.put("installedCertSha256", validation.installedCertSha256);
                    conflictRes.put("incomingCertSha256", validation.incomingCertSha256);
                    emitProgress("error", 0, downloaded, downloaded);
                    call.resolve(conflictRes);
                    return;
                }
                if (validation.errorMessage != null) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    if (validation.alreadyUpToDate) {
                        SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
                        prefs.edit().remove(PREF_LAST_NOTIFIED_UPDATE_CODE).apply();
                        NotificationManager nm =
                            (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                        if (nm != null) {
                            nm.cancel(BackgroundSyncJobService.UPDATE_NOTIFICATION_ID);
                        }
                        emitProgress("installed", 100, downloaded, downloaded);
                        JSObject upToDate = new JSObject();
                        upToDate.put("status", "already_installed");
                        upToDate.put("fileReady", false);
                        call.resolve(upToDate);
                        return;
                    }
                    throw new IllegalStateException(validation.errorMessage);
                }

                if (finalApk.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalApk.delete();
                }
                if (!tmpFile.renameTo(finalApk)) {
                    throw new IllegalStateException("تعذر حفظ ملف التحديث للتثبيت.");
                }

                if (!canInstallPackages(context)) {
                    emitProgress("needs_permission", 100, downloaded, downloaded);
                    openUnknownSourcesSettings(context);
                    JSObject res = new JSObject();
                    res.put("status", "needs_install_permission");
                    res.put("fileReady", true);
                    call.resolve(res);
                    return;
                }

                launchApkInstaller(context, finalApk);
                emitProgress("ready_to_install", 100, downloaded, downloaded);
                JSObject res = new JSObject();
                res.put("status", "installer_launched");
                res.put("fileReady", true);
                call.resolve(res);
            } catch (CancellationException canceledEx) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
                emitProgress("canceled", 0, 0L, -1L);
                JSObject res = new JSObject();
                res.put("status", "canceled");
                res.put("fileReady", false);
                call.resolve(res);
            } catch (Exception ex) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
                if (cancelRequested.get()) {
                    emitProgress("canceled", 0, 0L, -1L);
                    JSObject res = new JSObject();
                    res.put("status", "canceled");
                    res.put("fileReady", false);
                    call.resolve(res);
                    return;
                }
                emitProgress("error", 0, 0L, -1L);
                String errMsg = ex.getMessage();
                if (errMsg != null && errMsg.matches(".*[\\u0600-\\u06FF].*")) {
                    call.reject(errMsg, ex);
                } else {
                    call.reject("تعذر تنزيل التحديث مباشرة، يرجى المحاولة مرة أخرى.", ex);
                }
            } finally {
                activeDownloadConn = null;
                cancelRequested.set(false);
                isDownloading.set(false);
            }
        });
    }

    private long downloadUrlToFile(String apkUrl, File tmpFile) throws Exception {
        HttpURLConnection conn = null;
        try {
            String currentUrl = apkUrl;
            int redirectCount = 0;
            while (true) {
                if (cancelRequested.get()) {
                    throw new CancellationException("تم إلغاء التنزيل.");
                }
                URL parsed = new URL(currentUrl);
                if (!"https".equalsIgnoreCase(parsed.getProtocol())) {
                    throw new SecurityException("رابط التحديث يجب أن يكون عبر HTTPS.");
                }
                conn = (HttpURLConnection) parsed.openConnection();
                activeDownloadConn = conn;
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(45000);
                conn.setRequestProperty(
                    "Accept",
                    "application/vnd.android.package-archive, application/octet-stream, */*"
                );
                conn.setRequestProperty("User-Agent", "BawabatAlMutafaweqat-Updater/1.0 Android");
                conn.connect();

                int code = conn.getResponseCode();
                if (
                    code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 ||
                    code == 308
                ) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    activeDownloadConn = null;
                    if (location == null || location.trim().isEmpty()) {
                        throw new IllegalStateException("تعذر تتبع رابط التنزيل المباشر.");
                    }
                    URL nextUrl = new URL(parsed, location.trim());
                    if (!"https".equalsIgnoreCase(nextUrl.getProtocol())) {
                        throw new SecurityException("رابط التوجيه غير آمن.");
                    }
                    currentUrl = nextUrl.toString();
                    redirectCount += 1;
                    if (redirectCount > MAX_REDIRECTS) {
                        throw new IllegalStateException("تجاوز رابط التنزيل الحد الأقصى للتوجيهات.");
                    }
                    continue;
                }
                if (code == HttpURLConnection.HTTP_NOT_FOUND) {
                    throw new IllegalStateException(
                        "لم يتم العثور على حزمة التحديث في الخادم (404). يرجى التأكد من أن مستودع GitHub عام (Public) أو إعادة رفع الحزمة على خادم عام."
                    );
                }
                if (code == HttpURLConnection.HTTP_UNAUTHORIZED || code == HttpURLConnection.HTTP_FORBIDDEN) {
                    throw new IllegalStateException(
                        "خادم التنزيل رفض الوصول إلى الحزمة (" + code + "). يجب أن يكون رابط الحزمة عاماً ومتاحاً دون تسجيل دخول."
                    );
                }
                if (code < 200 || code >= 300) {
                    throw new IllegalStateException("خادم التنزيل أعاد رمز الحالة: " + code);
                }
                break;
            }

            String contentType = conn.getContentType();
            if (contentType != null && contentType.toLowerCase().contains("text/html")) {
                throw new IllegalStateException(
                    "رابط التنزيل يفتح صفحة ويب أو تسجيل دخول بدلاً من ملف الحزمة APK. يرجى استخدام رابط تحميل مباشر عام."
                );
            }

            long totalBytes = conn.getContentLengthLong();
            long downloaded = 0L;
            long lastNotifyAt = 0L;
            byte[] buffer = new byte[16 * 1024];

            try (
                InputStream input = new BufferedInputStream(conn.getInputStream());
                FileOutputStream output = new FileOutputStream(tmpFile)
            ) {
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (cancelRequested.get()) {
                        throw new CancellationException("تم إلغاء التنزيل.");
                    }
                    output.write(buffer, 0, read);
                    downloaded += read;
                    long now = System.currentTimeMillis();
                    if (now - lastNotifyAt >= 100L) {
                        lastNotifyAt = now;
                        int pct = totalBytes > 0
                            ? (int) Math.min(99L, Math.round((downloaded * 100.0) / totalBytes))
                            : 0;
                        emitProgress("downloading", pct, downloaded, totalBytes);
                    }
                }
                output.flush();
            }
            return downloaded;
        } finally {
            activeDownloadConn = null;
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    @PluginMethod
    public void installCachedApk(PluginCall call) {
        try {
            Context context = getContext();
            File apkFile = getTargetApkFile(context);
            if (!isValidApkFile(apkFile)) {
                JSObject res = new JSObject();
                res.put("status", "missing_cached_file");
                res.put("fileReady", false);
                call.resolve(res);
                return;
            }
            if (!canInstallPackages(context)) {
                openUnknownSourcesSettings(context);
                JSObject res = new JSObject();
                res.put("status", "needs_install_permission");
                res.put("fileReady", true);
                call.resolve(res);
                return;
            }
            launchApkInstaller(context, apkFile);
            JSObject res = new JSObject();
            res.put("status", "installer_launched");
            res.put("fileReady", true);
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("تعذر بدء تثبيت الحزمة المحفوظة.", ex);
        }
    }

    @PluginMethod
    public void installIpaUpdate(PluginCall call) {
        JSObject res = new JSObject();
        res.put("status", "unsupported_platform");
        call.resolve(res);
    }

    @PluginMethod
    public void syncBackgroundContext(PluginCall call) {
        try {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();

            String apiOrigin = normalizeHttpsOrigin(call.getString("apiOrigin"));
            if (apiOrigin != null) {
                editor.putString(PREF_API_ORIGIN, apiOrigin);
            }

            String githubRepo = normalizeGithubSlug(call.getString("githubRepo"));
            if (githubRepo != null) {
                editor.putString(PREF_GITHUB_REPO, githubRepo);
            } else if (!prefs.contains(PREF_GITHUB_REPO)) {
                editor.putString(PREF_GITHUB_REPO, DEFAULT_GITHUB_REPO);
            }

            putIfPresent(editor, PREF_API_KEY, call.getString("apiKey"));
            putIfPresent(editor, PREF_PROJECT_ID, call.getString("projectId"));
            putIfPresent(editor, PREF_DB_ID, call.getString("firestoreDatabaseId"));

            String role = call.getString("role");
            if (role != null && !role.trim().isEmpty()) {
                editor.putString(PREF_ROLE, role.trim().toLowerCase());
            }

            String adminId = call.getString("adminId");
            if (adminId != null && !adminId.trim().isEmpty()) {
                editor.putString(PREF_ROLE, "admin");
                editor.putString(PREF_ADMIN_ID, adminId.trim());
                editor.remove(PREF_STUDENT_ID);
                editor.remove(PREF_STUDENT_UID);
                editor.remove(PREF_SNAPSHOT_JSON);
                putIfPresent(editor, PREF_REFRESH_TOKEN, call.getString("refreshToken"));
                putIfPresent(editor, PREF_ADMIN_SNAPSHOT_JSON, call.getString("adminSnapshotJson"));
            }

            String studentId = call.getString("studentId");
            if (studentId != null && !studentId.trim().isEmpty()) {
                editor.putString(PREF_ROLE, "student");
                editor.putString(PREF_STUDENT_ID, studentId.trim());
                editor.remove(PREF_ADMIN_ID);
                editor.remove(PREF_ADMIN_SNAPSHOT_JSON);
                putIfPresent(editor, PREF_STUDENT_UID, call.getString("studentUid"));
                putIfPresent(editor, PREF_SCHOOL_ID, call.getString("schoolId"));
                putIfPresent(editor, PREF_GRADE_LEVEL, call.getString("gradeLevel"));
                putIfPresent(editor, PREF_SECTION, call.getString("section"));
                putIfPresent(editor, PREF_REFRESH_TOKEN, call.getString("refreshToken"));
                putIfPresent(editor, PREF_SNAPSHOT_JSON, call.getString("snapshotJson"));
            }

            editor.apply();
            BackgroundSyncJobService.cancelStickyMonitorNotification(context);
            BackgroundSyncJobService.schedulePeriodic(context);
            BackgroundSyncWorker.schedulePeriodic(context);
            BackgroundSyncAlarmReceiver.scheduleNext(context, 15_000L);

            JSObject res = new JSObject();
            res.put("ok", true);
            call.resolve(res);
        } catch (Exception ex) {
            JSObject res = new JSObject();
            res.put("ok", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void clearStudentBackgroundContext(PluginCall call) {
        try {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                .remove(PREF_ROLE)
                .remove(PREF_STUDENT_ID)
                .remove(PREF_STUDENT_UID)
                .remove(PREF_ADMIN_ID)
                .remove(PREF_SCHOOL_ID)
                .remove(PREF_GRADE_LEVEL)
                .remove(PREF_SECTION)
                .remove(PREF_REFRESH_TOKEN)
                .remove(PREF_SNAPSHOT_JSON)
                .remove(PREF_ADMIN_SNAPSHOT_JSON)
                .apply();
            BackgroundSyncJobService.cancelStickyMonitorNotification(context);
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void clearUpdateNotification(PluginCall call) {
        try {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().remove(PREF_LAST_NOTIFIED_UPDATE_CODE).apply();
            NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(BackgroundSyncJobService.UPDATE_NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void clearDeliveredNotifications(PluginCall call) {
        try {
            Context context = getContext();
            BackgroundSyncJobService.cancelStickyMonitorNotification(context);
            BackgroundSyncJobService.clearDeliveredNotifications(context);
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingLaunchAction(PluginCall call) {
        call.resolve(MainActivity.consumePendingLaunchAction());
    }

    @PluginMethod
    public void isFirebaseMessagingConfigured(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            int googleAppId = context.getResources().getIdentifier(
                "google_app_id",
                "string",
                context.getPackageName()
            );
            int senderId = context.getResources().getIdentifier(
                "gcm_defaultSenderId",
                "string",
                context.getPackageName()
            );
            res.put("configured", googleAppId != 0 && senderId != 0);
        } catch (Throwable ignored) {
            res.put("configured", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void showLocalAlerts(PluginCall call) {
        JSObject res = new JSObject();
        int shown = 0;
        try {
            Context context = getContext();
            JSArray alerts = call.getArray("alerts");
            if (alerts == null || alerts.length() == 0) {
                res.put("shown", 0);
                call.resolve(res);
                return;
            }

            int max = Math.min(alerts.length(), 6);
            for (int i = 0; i < max; i++) {
                JSONObject item = alerts.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "alert_" + i).trim();
                String type = item.optString("type", "notice").trim();
                String title = item.optString("title", "").trim();
                String message = item.optString("message", "").trim();
                String targetTab = item.optString("targetTab", "notices").trim();
                if (title.isEmpty() && message.isEmpty()) continue;

                boolean isUpdate = "update".equals(type);
                String channelId = isUpdate
                    ? BackgroundSyncJobService.CHANNEL_UPDATES
                    : BackgroundSyncJobService.CHANNEL_ALERTS;
                String channelName = isUpdate ? "تحديثات التطبيق" : "تنبيهات بوابة المتفوقات";
                int notifId = isUpdate
                    ? BackgroundSyncJobService.UPDATE_NOTIFICATION_ID
                    : 95000 + Math.abs(id.hashCode() % 10000);

                boolean ok = BackgroundSyncJobService.postSystemNotification(
                    context,
                    channelId,
                    channelName,
                    notifId,
                    !title.isEmpty() ? title : "بوابة المتفوقات",
                    message,
                    isUpdate ? null : targetTab,
                    isUpdate ? "open_update" : null,
                    !isUpdate
                );
                if (ok) shown++;
            }
        } catch (Throwable ignored) {
        }
        res.put("shown", shown);
        call.resolve(res);
    }

    @PluginMethod
    public void getBackgroundSyncStatus(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            boolean notificationsEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
            boolean ignoringBattery = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                ignoringBattery = pm == null || pm.isIgnoringBatteryOptimizations(context.getPackageName());
            }
            int googleAppId = context.getResources().getIdentifier(
                "google_app_id",
                "string",
                context.getPackageName()
            );
            int senderId = context.getResources().getIdentifier(
                "gcm_defaultSenderId",
                "string",
                context.getPackageName()
            );
            String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase() : "";
            boolean isOemRestricted =
                manufacturer.contains("xiaomi") ||
                manufacturer.contains("redmi") ||
                manufacturer.contains("poco") ||
                manufacturer.contains("huawei") ||
                manufacturer.contains("honor") ||
                manufacturer.contains("oppo") ||
                manufacturer.contains("realme") ||
                manufacturer.contains("vivo") ||
                manufacturer.contains("infinix") ||
                manufacturer.contains("tecno");

            boolean exactAlarmAllowed = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
                exactAlarmAllowed = am == null || am.canScheduleExactAlarms();
            }

            res.put("notificationsEnabled", notificationsEnabled);
            res.put("ignoringBatteryOptimizations", ignoringBattery);
            res.put("firebaseMessagingConfigured", googleAppId != 0 && senderId != 0);
            res.put("foregroundServiceRunning", false);
            res.put("workManagerScheduled", true);
            res.put("exactAlarmAllowed", exactAlarmAllowed);
            res.put("lastBgSyncAt", prefs.getLong(PREF_LAST_BG_SYNC_AT, 0L));
            res.put("lastBgSyncStatus", prefs.getString(PREF_LAST_BG_SYNC_STATUS, ""));
            res.put("isOemRestricted", isOemRestricted);
            res.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        } catch (Throwable ignored) {
        }
        call.resolve(res);
    }

    @PluginMethod
    public void requestExactAlarmPermission(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
                if (am != null && !am.canScheduleExactAlarms()) {
                    Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                    intent.setData(Uri.parse("package:" + context.getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntentSafely(context, intent);
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                }
            }
            res.put("opened", false);
            res.put("alreadyAllowed", true);
        } catch (Throwable ignored) {
            res.put("opened", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName())) {
                    res.put("opened", false);
                    res.put("alreadyIgnoring", true);
                    call.resolve(res);
                    return;
                }
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startIntentSafely(context, intent);
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                } catch (Throwable fallbackErr) {
                    Intent listIntent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    listIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntentSafely(context, listIntent);
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                }
            }
            res.put("opened", false);
            res.put("alreadyIgnoring", true);
        } catch (Throwable ignored) {
            res.put("opened", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void openAppNotificationSettings(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                    .setData(Uri.parse("package:" + context.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startIntentSafely(context, intent);
            res.put("opened", true);
        } catch (Throwable ignored) {
            res.put("opened", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void openOemAutostartSettings(PluginCall call) {
        JSObject res = new JSObject();
        Context context = getContext();
        Intent[] candidates = new Intent[] {
            new Intent().setComponent(new ComponentName(
                "com.miui.securitycenter",
                "com.miui.permcenter.autostart.AutoStartManagementActivity"
            )),
            new Intent("miui.intent.action.APP_PERM_EDITOR")
                .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
                .putExtra("extra_pkgname", context.getPackageName()),
            new Intent().setComponent(new ComponentName(
                "com.huawei.systemmanager",
                "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.coloros.safecenter",
                "com.coloros.safecenter.permission.startup.StartupAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.oppo.safe",
                "com.oppo.safe.permission.startup.StartupAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.iqoo.secure",
                "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.vivo.permissionmanager",
                "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"
            )),
        };

        PackageManager pm = context.getPackageManager();
        for (Intent candidate : candidates) {
            try {
                if (pm.resolveActivity(candidate, PackageManager.MATCH_DEFAULT_ONLY) != null) {
                    candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntentSafely(context, candidate);
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                }
            } catch (Throwable ignored) {
            }
        }
        try {
            Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(Uri.parse("package:" + context.getPackageName()));
            details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startIntentSafely(context, details);
            res.put("opened", true);
        } catch (Throwable ignored) {
            res.put("opened", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void sendTestHeadsUpNotification(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            boolean ok = BackgroundSyncJobService.postSystemNotification(
                context,
                BackgroundSyncJobService.CHANNEL_ALERTS,
                "تنبيهات بوابة المتفوقات",
                94999,
                "اختبار الإشعار المنبثق — بوابة المتفوقات",
                "إذا ظهر هذا الإشعار في أعلى الشاشة مع الصوت والاهتزاز، فالتنبيهات المنبثقة مفعلة بنجاح.",
                "notices",
                null,
                true
            );
            res.put("sent", ok);
        } catch (Throwable ignored) {
            res.put("sent", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void runBackgroundCheckNow(PluginCall call) {
        Context context = getContext().getApplicationContext();
        metadataExecutor.execute(() -> {
            BackgroundSyncJobService.runSyncCycle(context, true);
            SharedPreferences prefs = context.getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("lastBgSyncAt", prefs.getLong(PREF_LAST_BG_SYNC_AT, 0L));
            res.put("lastBgSyncStatus", prefs.getString(PREF_LAST_BG_SYNC_STATUS, ""));
            call.resolve(res);
        });
    }

    private void startIntentSafely(Context context, Intent intent) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().startActivity(intent));
        } else {
            context.startActivity(intent);
        }
    }

    private static void putIfPresent(SharedPreferences.Editor editor, String key, String value) {
        if (value != null && !value.trim().isEmpty()) {
            editor.putString(key, value.trim());
        }
    }

    private File getTargetApkFile(Context context) {
        return new File(new File(context.getCacheDir(), UPDATES_DIR), APK_FILENAME);
    }

    private boolean canInstallPackages(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return context.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private boolean isValidApkFile(File file) {
        if (file == null || !file.exists() || !file.isFile() || file.length() < MIN_VALID_APK_BYTES) {
            return false;
        }
        byte[] header = new byte[2];
        try (FileInputStream fis = new FileInputStream(file)) {
            int read = fis.read(header);
            return read == 2 && header[0] == 0x50 && header[1] == 0x4B; // 'P' 'K' ZIP/APK magic
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void saveApkToDownloadsAndOpenUninstall(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context context = getContext();
            String url = call.getString("url");
            String fileName = call.getString("fileName");
            if (fileName == null || fileName.trim().isEmpty()) {
                fileName = "BawabatAlMutafaweqat-latest.apk";
            }
            fileName = fileName.replaceAll("[^A-Za-z0-9._-]", "_");

            boolean saved = false;
            boolean openedBrowser = false;
            File cachedApk = getTargetApkFile(context);
            if (isValidApkFile(cachedApk)) {
                saved = copyFileToPublicDownloads(context, cachedApk, fileName);
            }
            if (!saved && url != null && url.trim().toLowerCase().startsWith("https://")) {
                try {
                    DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url.trim()));
                        req.setTitle("بوابة المتفوقات — حزمة التحديث");
                        req.setDescription("جارٍ حفظ حزمة التحديث في التنزيلات");
                        req.setMimeType("application/vnd.android.package-archive");
                        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                        dm.enqueue(req);
                        saved = true;
                    }
                } catch (Throwable dmErr) {
                    try {
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
                        viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startIntentSafely(context, viewIntent);
                        openedBrowser = true;
                    } catch (Throwable ignored) {
                    }
                }
            }

            boolean openedUninstall = false;
            try {
                Intent uninstallIntent = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + context.getPackageName()));
                uninstallIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startIntentSafely(context, uninstallIntent);
                openedUninstall = true;
            } catch (Throwable err) {
                try {
                    Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.getPackageName()));
                    details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntentSafely(context, details);
                    openedUninstall = true;
                } catch (Throwable ignored) {
                }
            }

            res.put("saved", saved);
            res.put("openedBrowser", openedBrowser);
            res.put("openedUninstall", openedUninstall);
            call.resolve(res);
        } catch (Throwable ex) {
            res.put("saved", false);
            res.put("openedUninstall", false);
            call.resolve(res);
        }
    }

    private boolean copyFileToPublicDownloads(Context context, File sourceFile, String displayName) {
        if (sourceFile == null || !sourceFile.exists() || !sourceFile.isFile()) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, displayName);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/vnd.android.package-archive");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return false;
                try (
                    InputStream in = new BufferedInputStream(new FileInputStream(sourceFile));
                    OutputStream out = context.getContentResolver().openOutputStream(uri)
                ) {
                    if (out == null) return false;
                    byte[] buf = new byte[16 * 1024];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                    out.flush();
                }
                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                context.getContentResolver().update(uri, doneValues, null, null);
                return true;
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    private static Set<String> extractSigningCertDigests(PackageInfo info) {
        Set<String> digests = new HashSet<>();
        if (info == null) return digests;
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo != null) {
                    Signature[] sigs = signingInfo.hasMultipleSigners()
                        ? signingInfo.getApkContentsSigners()
                        : signingInfo.getSigningCertificateHistory();
                    addSignatureDigests(sigs, sha256, digests);
                }
            }
            if (digests.isEmpty() && info.signatures != null) {
                // Fallback for OEM ROMs (e.g. MIUI/HyperOS) where getPackageArchiveInfo leaves signingInfo null
                addSignatureDigests(info.signatures, sha256, digests);
            }
        } catch (Throwable ignored) {
            return new HashSet<>();
        }
        return digests;
    }

    private static void addSignatureDigests(Signature[] sigs, MessageDigest sha256, Set<String> out) {
        if (sigs == null) return;
        for (Signature sig : sigs) {
            if (sig == null) continue;
            byte[] hash = sha256.digest(sig.toByteArray());
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            out.add(hex.toString());
        }
    }

    private static Set<String> extractCertDigestsFromZipArchive(File apkFile) {
        Set<String> digests = new HashSet<>();
        if (apkFile == null || !apkFile.exists()) return digests;
        try (ZipFile zip = new ZipFile(apkFile)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                String name = entry.getName();
                if (name == null) continue;
                String upper = name.toUpperCase();
                if (upper.startsWith("META-INF/") && (upper.endsWith(".RSA") || upper.endsWith(".DSA") || upper.endsWith(".EC"))) {
                    byte[] raw;
                    try (InputStream is = zip.getInputStream(entry); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[4096];
                        int r;
                        while ((r = is.read(buf)) != -1) {
                            baos.write(buf, 0, r);
                        }
                        raw = baos.toByteArray();
                    }
                    CertificateFactory cf = CertificateFactory.getInstance("X.509");
                    MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
                    for (int i = 0; i < raw.length - 10; i++) {
                        if (raw[i] == 0x30 && (raw[i + 1] & 0x80) != 0) {
                            int lenBytes = raw[i + 1] & 0x7f;
                            if (lenBytes >= 1 && lenBytes <= 3 && i + 2 + lenBytes < raw.length) {
                                int bodyLen = 0;
                                for (int k = 0; k < lenBytes; k++) {
                                    bodyLen = (bodyLen << 8) | (raw[i + 2 + k] & 0xff);
                                }
                                int totalLen = 2 + lenBytes + bodyLen;
                                if (totalLen > 200 && i + totalLen <= raw.length) {
                                    try {
                                        Certificate cert = cf.generateCertificate(new ByteArrayInputStream(raw, i, totalLen));
                                        byte[] hash = sha256.digest(cert.getEncoded());
                                        StringBuilder hex = new StringBuilder(hash.length * 2);
                                        for (byte b : hash) {
                                            hex.append(String.format("%02x", b));
                                        }
                                        digests.add(hex.toString());
                                        break;
                                    } catch (Throwable ignored) {
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return digests;
    }

    private static final class ArchiveValidationResult {
        final String errorMessage;
        final boolean alreadyUpToDate;
        final boolean signatureConflict;
        final String installedCertSha256;
        final String incomingCertSha256;

        ArchiveValidationResult(
            String errorMessage,
            boolean alreadyUpToDate,
            boolean signatureConflict,
            String installedCertSha256,
            String incomingCertSha256
        ) {
            this.errorMessage = errorMessage;
            this.alreadyUpToDate = alreadyUpToDate;
            this.signatureConflict = signatureConflict;
            this.installedCertSha256 = installedCertSha256;
            this.incomingCertSha256 = incomingCertSha256;
        }
    }

    private ArchiveValidationResult validateArchiveForInPlaceUpgrade(Context context, File apkFile) {
        try {
            PackageManager pm = context.getPackageManager();
            String installedPkg = context.getPackageName();
            int sigFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES)
                : PackageManager.GET_SIGNATURES;

            PackageInfo installedInfo = pm.getPackageInfo(installedPkg, sigFlags);
            long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? installedInfo.getLongVersionCode()
                : installedInfo.versionCode;

            PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), sigFlags);
            if (archiveInfo == null || archiveInfo.packageName == null) {
                return new ArchiveValidationResult(null, false, false, "", "");
            }
            if (!installedPkg.equals(archiveInfo.packageName)) {
                return new ArchiveValidationResult(
                    "ملف التحديث لا يطابق التطبيق الحالي، تم إلغاء التثبيت حفاظاً على بياناتك.",
                    false,
                    false,
                    "",
                    ""
                );
            }
            long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? archiveInfo.getLongVersionCode()
                : archiveInfo.versionCode;
            if (archiveCode <= installedCode) {
                return new ArchiveValidationResult(
                    "الإصدار المثبت حالياً أحدث من أو مطابق للتحديث المتاح.",
                    true,
                    false,
                    "",
                    ""
                );
            }

            Set<String> installedCerts = extractSigningCertDigests(installedInfo);
            Set<String> archiveCerts = extractSigningCertDigests(archiveInfo);
            if (archiveCerts.isEmpty()) {
                archiveCerts = extractCertDigestsFromZipArchive(apkFile);
            }
            String installedPrimary = installedCerts.isEmpty() ? "" : installedCerts.iterator().next();
            String archivePrimary = archiveCerts.isEmpty() ? "" : archiveCerts.iterator().next();
            if (!installedCerts.isEmpty() && !archiveCerts.isEmpty()) {
                boolean hasMatch = false;
                for (String digest : archiveCerts) {
                    if (installedCerts.contains(digest)) {
                        hasMatch = true;
                        break;
                    }
                }
                if (!hasMatch) {
                    return new ArchiveValidationResult(
                        "تعذر التحديث المباشر لأن توقيع الحزمة الجديدة مختلف عن الحزمة المثبتة.",
                        false,
                        true,
                        installedPrimary,
                        archivePrimary
                    );
                }
            }
            return new ArchiveValidationResult(null, false, false, installedPrimary, archivePrimary);
        } catch (Exception ignored) {
            return new ArchiveValidationResult(null, false, false, "", "");
        }
    }

    private void openUnknownSourcesSettings(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        final Intent settingsIntent = new Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + context.getPackageName())
        );
        settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().startActivity(settingsIntent));
        } else {
            context.startActivity(settingsIntent);
        }
    }

    private void launchApkInstaller(Context context, File apkFile) {
        // Prefer Android PackageInstaller session API (same mechanism used by ReVanced / Obtainium)
        // for clean in-place upgrades with explicit conflict/storage feedback, and fall back to FileProvider.
        try {
            PackageInstaller installer = context.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL
            );
            params.setAppPackageName(context.getPackageName());
            params.setSize(apkFile.length());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_UNSPECIFIED);
            }

            int sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                try (
                    InputStream in = new BufferedInputStream(new FileInputStream(apkFile));
                    OutputStream out = session.openWrite("app-update.apk", 0, apkFile.length())
                ) {
                    byte[] buffer = new byte[64 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                    }
                    session.fsync(out);
                }

                Intent callbackIntent = new Intent(context, UpdateInstallReceiver.class);
                callbackIntent.setAction(UpdateInstallReceiver.ACTION_INSTALL_RESULT);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    piFlags |= PendingIntent.FLAG_MUTABLE;
                }
                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                    context,
                    sessionId,
                    callbackIntent,
                    piFlags
                );
                session.commit(pendingIntent.getIntentSender());
                return;
            }
        } catch (Throwable ignored) {
            // Fall back cleanly to FileProvider ACTION_VIEW installer
        }

        Uri contentUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );
        final Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().startActivity(installIntent));
        } else {
            context.startActivity(installIntent);
        }
    }

    private void emitProgress(String stage, int percent, long bytesRead, long totalBytes) {
        JSObject payload = new JSObject();
        payload.put("stage", stage);
        payload.put("percent", percent);
        payload.put("bytesRead", bytesRead);
        payload.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", payload);
    }

    @Override
    protected void handleOnDestroy() {
        downloadExecutor.shutdownNow();
        metadataExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
