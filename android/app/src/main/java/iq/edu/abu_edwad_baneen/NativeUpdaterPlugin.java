package iq.edu.abu_edwad_baneen;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "NativeUpdater")
public class NativeUpdaterPlugin extends Plugin {

    private static final String UPDATES_DIR = "updates";
    private static final String APK_FILENAME = "app-update.apk";
    private static final long MIN_VALID_APK_BYTES = 100L * 1024L;
    private static final int MAX_REDIRECTS = 8;

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            String packageName = context.getPackageName();
            PackageInfo pInfo = pm.getPackageInfo(packageName, 0);

            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pInfo.getLongVersionCode()
                : pInfo.versionCode;
            String versionName = pInfo.versionName != null ? pInfo.versionName : "1.0.0";

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", versionName);
            ret.put("packageName", packageName);
            ret.put("platform", "android");
            ret.put("canRequestPackageInstalls", canInstallPackages(context));
            ret.put("cachedApkReady", isValidApkFile(getTargetApkFile(context)));
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("تعذر قراءة معلومات التطبيق المثبت.", ex);
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String rawUrl = call.getString("url");
        if (rawUrl == null || !rawUrl.trim().toLowerCase().startsWith("https://")) {
            call.reject("رابط حزمة التحديث غير صالح.");
            return;
        }
        final String apkUrl = rawUrl.trim();

        if (!isDownloading.compareAndSet(false, true)) {
            call.reject("التنزيل قيد التقدم بالفعل.");
            return;
        }

        downloadExecutor.execute(() -> {
            HttpURLConnection conn = null;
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

                String currentUrl = apkUrl;
                int redirectCount = 0;
                while (true) {
                    URL parsed = new URL(currentUrl);
                    conn = (HttpURLConnection) parsed.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(45000);
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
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
                    if (code < 200 || code >= 300) {
                        throw new IllegalStateException("خادم التنزيل أعاد رمز الحالة: " + code);
                    }
                    break;
                }

                String contentType = conn.getContentType();
                if (contentType != null && contentType.toLowerCase().contains("text/html")) {
                    throw new IllegalStateException("تعذر تنزيل ملف التحديث من المصدر الحالي.");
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

                emitProgress("verifying", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded);

                if (!isValidApkFile(tmpFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    throw new IllegalStateException("الملف الذي تم تنزيله غير صالح للتثبيت.");
                }

                String archiveError = validateArchiveForInPlaceUpgrade(context, tmpFile);
                if (archiveError != null) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    throw new IllegalStateException(archiveError);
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
            } catch (Exception ex) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
                emitProgress("error", 0, 0L, -1L);
                String errMsg = ex.getMessage();
                if (errMsg != null && errMsg.matches(".*[\\u0600-\\u06FF].*")) {
                    call.reject(errMsg, ex);
                } else {
                    call.reject("تعذر تنزيل التحديث مباشرة، يرجى المحاولة مرة أخرى.", ex);
                }
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                isDownloading.set(false);
            }
        });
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

    private String validateArchiveForInPlaceUpgrade(Context context, File apkFile) {
        try {
            PackageManager pm = context.getPackageManager();
            String installedPkg = context.getPackageName();
            PackageInfo installedInfo = pm.getPackageInfo(installedPkg, 0);
            long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? installedInfo.getLongVersionCode()
                : installedInfo.versionCode;

            PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
            if (archiveInfo == null || archiveInfo.packageName == null) {
                return null;
            }
            if (!installedPkg.equals(archiveInfo.packageName)) {
                return "ملف التحديث لا يطابق التطبيق الحالي، تم إلغاء التثبيت حفاظاً على بياناتك.";
            }
            long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? archiveInfo.getLongVersionCode()
                : archiveInfo.versionCode;
            if (archiveCode <= installedCode) {
                return "الإصدار المثبت حالياً أحدث من أو مطابق للتحديث المتاح.";
            }
            return null;
        } catch (Exception ignored) {
            return null;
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
        super.handleOnDestroy();
    }
}
