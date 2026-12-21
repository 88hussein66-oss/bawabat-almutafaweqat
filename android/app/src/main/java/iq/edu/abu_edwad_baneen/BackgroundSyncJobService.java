package iq.edu.abu_edwad_baneen;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.app.Notification;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.concurrent.atomic.AtomicBoolean;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Periodic background sync running even when the app is closed.
 * 1. Checks GitHub Releases for newer APK builds and posts a persistent high-priority update alert.
 * 2. Refreshes the student's Firebase ID token and polls Firestore REST API for new grades, notices,
 *    schedules, schedule images, exams, school files, admin replies, and birthday greetings.
 */
public class BackgroundSyncJobService extends JobService {

    public static final int JOB_ID = 94010;
    public static final int LEGACY_MONITOR_NOTIFICATION_ID = 94001;
    public static final int UPDATE_NOTIFICATION_ID = 94022;
    private static final int ALERT_NOTIFICATION_BASE_ID = 94100;
    public static final String LEGACY_MONITOR_CHANNEL_ID = "mutafawiqat_bg_monitor_v1";
    public static final String CHANNEL_ALERTS = "mutafawiqat_alerts_v3";
    public static final String CHANNEL_UPDATES = "mutafawiqat_updates_v3";
    private static final long[] HEADS_UP_VIBRATE_PATTERN = new long[] {0L, 260L, 140L, 260L};
    private static final AtomicBoolean SYNC_RUNNING = new AtomicBoolean(false);

    private final ExecutorService workerExecutor = Executors.newSingleThreadExecutor();

    public static void schedulePeriodic(Context context) {
        if (context == null) return;
        try {
            JobScheduler scheduler =
                (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler == null) return;

            boolean alreadyScheduled = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                alreadyScheduled = scheduler.getPendingJob(JOB_ID) != null;
            } else {
                List<JobInfo> pending = scheduler.getAllPendingJobs();
                if (pending != null) {
                    for (JobInfo info : pending) {
                        if (info != null && info.getId() == JOB_ID) {
                            alreadyScheduled = true;
                            break;
                        }
                    }
                }
            }
            if (alreadyScheduled) {
                return;
            }

            JobInfo.Builder builder = new JobInfo.Builder(
                JOB_ID,
                new ComponentName(context, BackgroundSyncJobService.class)
            )
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true);

            long intervalMs = 15L * 60L * 1000L;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                builder.setPeriodic(intervalMs, 5L * 60L * 1000L);
            } else {
                builder.setPeriodic(intervalMs);
            }
            scheduler.schedule(builder.build());
        } catch (Throwable ignored) {
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        workerExecutor.execute(() -> {
            try {
                Context appCtx = getApplicationContext();
                BackgroundSyncWorker.schedulePeriodic(appCtx);
                runSyncCycle(appCtx, false);
            } catch (Throwable ignored) {
            } finally {
                jobFinished(params, false);
            }
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    @Override
    public void onDestroy() {
        workerExecutor.shutdownNow();
        super.onDestroy();
    }

    public static void cancelStickyMonitorNotification(Context context) {
        if (context == null) return;
        try {
            NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.cancel(LEGACY_MONITOR_NOTIFICATION_ID);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    nm.deleteNotificationChannel(LEGACY_MONITOR_CHANNEL_ID);
                } catch (Throwable ignored) {
                }
            }
        } catch (Throwable ignored) {
        }
    }

    public static void clearDeliveredNotifications(Context context) {
        if (context == null) return;
        try {
            NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancelAll();
            }
        } catch (Throwable ignored) {
        }
    }

    public static void runSyncCycle(Context context) {
        runSyncCycle(context, false);
    }

    public static void runSyncCycle(Context context, boolean forceUpdateCheck) {
        if (context == null) return;
        cancelStickyMonitorNotification(context);
        if (!SYNC_RUNNING.compareAndSet(false, true)) {
            return;
        }
        try {
            SharedPreferences prefs = context.getSharedPreferences(
                NativeUpdaterPlugin.BG_PREFS_NAME,
                Context.MODE_PRIVATE
            );
            String dataStatus;
            String role = prefs.getString(NativeUpdaterPlugin.PREF_ROLE, "student").trim();
            if ("admin".equalsIgnoreCase(role)) {
                dataStatus = checkAdminMessagesBackground(context, prefs);
            } else {
                dataStatus = checkStudentDataBackground(context, prefs);
            }

            long now = System.currentTimeMillis();
            long lastUpdCheck = prefs.getLong(NativeUpdaterPlugin.PREF_LAST_UPDATE_CHECK_AT, 0L);
            String updateStatus = "upd:throttled";
            if (forceUpdateCheck || now - lastUpdCheck >= 2L * 60L * 1000L || lastUpdCheck <= 0L) {
                prefs.edit().putLong(NativeUpdaterPlugin.PREF_LAST_UPDATE_CHECK_AT, now).apply();
                updateStatus = checkAppUpdateBackground(context, prefs);
            }

            prefs.edit()
                .putLong(NativeUpdaterPlugin.PREF_LAST_BG_SYNC_AT, now)
                .putString(NativeUpdaterPlugin.PREF_LAST_BG_SYNC_STATUS, dataStatus + "|" + updateStatus)
                .apply();
        } catch (Throwable ignored) {
        } finally {
            SYNC_RUNNING.set(false);
        }
    }

    private static String checkAppUpdateBackground(Context context, SharedPreferences prefs) {
        try {
            String apiOrigin = prefs.getString(NativeUpdaterPlugin.PREF_API_ORIGIN, "").trim();
            String repoSlug = NativeUpdaterPlugin.normalizeGithubSlug(
                prefs.getString(
                    NativeUpdaterPlugin.PREF_GITHUB_REPO,
                    NativeUpdaterPlugin.DEFAULT_GITHUB_REPO
                )
            );
            if (repoSlug == null && apiOrigin.isEmpty()) return "upd:no_repo";

            String rawPayload = NativeUpdaterPlugin.fetchReleasePayloadFromApiOrGithub(
                apiOrigin,
                repoSlug,
                6000
            );
            if (rawPayload == null || rawPayload.trim().isEmpty()) return "upd:no_release";

            JSONObject json = new JSONObject(rawPayload);
            if (json.has("available") && !json.optBoolean("available", true)) {
                return "upd:no_release";
            }
            long remoteCode = extractVersionCodeFromPayload(json);
            if (remoteCode < 1L) return "upd:invalid_ver";

            PackageInfo pkgInfo = context.getPackageManager().getPackageInfo(
                context.getPackageName(),
                0
            );
            long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pkgInfo.getLongVersionCode()
                : pkgInfo.versionCode;

            NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);

            if (installedCode >= remoteCode) {
                prefs.edit().remove(NativeUpdaterPlugin.PREF_LAST_NOTIFIED_UPDATE_CODE).apply();
                if (nm != null) {
                    nm.cancel(UPDATE_NOTIFICATION_ID);
                }
                return "upd:up_to_date";
            }

            long lastNotified = prefs.getLong(
                NativeUpdaterPlugin.PREF_LAST_NOTIFIED_UPDATE_CODE,
                -1L
            );
            if (lastNotified == remoteCode) {
                return "upd:already_notified";
            }

            String versionName = json.optString("versionName", "").trim();
            if (versionName.isEmpty()) {
                String tag = json.optString("tag_name", "").trim();
                versionName = tag.replaceFirst("^[vV]", "");
            }
            String releaseTitle = json.optString("releaseTitle", "").trim();
            if (releaseTitle.isEmpty()) {
                releaseTitle = json.optString("name", "").trim();
            }
            if (releaseTitle.isEmpty()) {
                releaseTitle = "يتوفر إصدار أحدث من بوابة المتفوقات";
            }
            String titleWithVer = versionName.isEmpty()
                ? releaseTitle
                : releaseTitle + " (" + versionName + ")";

            String releaseNotes = json.optString("releaseNotes", "").trim();
            if (releaseNotes.isEmpty()) {
                releaseNotes = "اضغطي لتنزيل التحديث وتثبيته مباشرة داخل التطبيق.";
            }

            if (
                postSystemNotification(
                    context,
                    CHANNEL_UPDATES,
                    "تحديثات التطبيق",
                    UPDATE_NOTIFICATION_ID,
                    titleWithVer,
                    releaseNotes,
                    null,
                    "open_update",
                    true
                )
            ) {
                prefs.edit()
                    .putLong(NativeUpdaterPlugin.PREF_LAST_NOTIFIED_UPDATE_CODE, remoteCode)
                    .apply();
                return "upd:notified:" + remoteCode;
            }
            return "upd:perm_blocked";
        } catch (Throwable ignored) {
            return "upd:error";
        }
    }

    private static long extractVersionCodeFromPayload(JSONObject json) {
        long direct = json.optLong("versionCode", 0L);
        if (direct >= 1L) return direct;

        String tag = json.optString("tag_name", "").trim();
        Matcher plusMatcher = Pattern.compile("\\+(\\d+)$").matcher(tag);
        if (plusMatcher.find()) {
            try {
                return Long.parseLong(plusMatcher.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        Matcher digitsMatcher = Pattern.compile("(\\d+)$").matcher(tag);
        if (digitsMatcher.find()) {
            try {
                return Long.parseLong(digitsMatcher.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        return 0L;
    }

    private static String checkAdminMessagesBackground(Context context, SharedPreferences prefs) {
        String apiKey = prefs.getString(NativeUpdaterPlugin.PREF_API_KEY, "").trim();
        String projectId = prefs.getString(NativeUpdaterPlugin.PREF_PROJECT_ID, "").trim();
        String dbId = prefs.getString(NativeUpdaterPlugin.PREF_DB_ID, "(default)").trim();
        if (dbId.isEmpty()) dbId = "(default)";
        String adminId = prefs.getString(NativeUpdaterPlugin.PREF_ADMIN_ID, "").trim();
        String refreshToken = prefs.getString(NativeUpdaterPlugin.PREF_REFRESH_TOKEN, "").trim();
        String snapshotJson = prefs.getString(NativeUpdaterPlugin.PREF_ADMIN_SNAPSHOT_JSON, "").trim();

        if (apiKey.isEmpty() || projectId.isEmpty() || adminId.isEmpty() || refreshToken.isEmpty()) {
            return "adm:no_ctx";
        }
        try {
            TokenPair tokens = exchangeRefreshToken(apiKey, refreshToken);
            if (tokens == null || tokens.idToken.isEmpty()) {
                return "adm:token_fail";
            }
            if (!tokens.refreshToken.isEmpty() && !tokens.refreshToken.equals(refreshToken)) {
                prefs.edit()
                    .putString(NativeUpdaterPlugin.PREF_REFRESH_TOKEN, tokens.refreshToken)
                    .apply();
            }
            String docsParent = "projects/" + projectId + "/databases/" + dbId + "/documents";
            List<DocRow> msgDocs = runFirestoreQuery(
                docsParent,
                tokens.idToken,
                buildCollectionQuery("directMessages", singleFilter("recipientAdminId", adminId), 200)
            );
            if (msgDocs == null) {
                return "adm:query_fail";
            }
            Set<String> prevUnread = new HashSet<>();
            boolean hasBaseline = false;
            if (!snapshotJson.isEmpty()) {
                JSONObject prev = new JSONObject(snapshotJson);
                if (adminId.equals(prev.optString("adminId", ""))) {
                    prevUnread = jsonArrayToSet(prev.optJSONArray("unreadStudentMessageIds"));
                    hasBaseline = true;
                }
            }

            JSONArray nextUnread = new JSONArray();
            List<PendingAlert> alerts = new ArrayList<>();
            for (DocRow m : msgDocs) {
                String senderRole = getStrField(m.fields, "senderRole", "student");
                boolean isReadByAdmin = getBoolField(m.fields, "isReadByAdmin", false);
                if ("student".equals(senderRole) && !isReadByAdmin) {
                    nextUnread.put(m.id);
                    if (hasBaseline && !prevUnread.contains(m.id)) {
                        String studentName = getStrField(m.fields, "studentFullName", "طالبة");
                        String subject = getStrField(m.fields, "subject", "");
                        String body = getStrField(m.fields, "body", "");
                        if (body.length() > 90) body = body.substring(0, 90);
                        String text = !subject.isEmpty()
                            ? subject + " — " + body
                            : (!body.isEmpty() ? body : "رسالة جديدة من الطالبة");
                        alerts.add(
                            new PendingAlert(
                                "admin-msg:" + m.id,
                                "messages",
                                "رسالة جديدة من " + studentName,
                                text
                            )
                        );
                    }
                }
            }

            JSONObject nextSnap = new JSONObject();
            nextSnap.put("adminId", adminId);
            nextSnap.put("unreadStudentMessageIds", nextUnread);
            prefs.edit()
                .putString(NativeUpdaterPlugin.PREF_ADMIN_SNAPSHOT_JSON, nextSnap.toString())
                .apply();

            if (!hasBaseline || alerts.isEmpty()) {
                return "adm:ok:" + (hasBaseline ? "0" : "baseline");
            }

            int emitted = 0;
            for (PendingAlert alert : alerts) {
                int notifId = ALERT_NOTIFICATION_BASE_ID + Math.abs(alert.dedupeId.hashCode() % 10000);
                postSystemNotification(
                    context,
                    CHANNEL_ALERTS,
                    "تنبيهات بوابة المتفوقات",
                    notifId,
                    alert.title,
                    alert.message,
                    alert.targetTab,
                    null,
                    true
                );
                emitted++;
                if (emitted >= 5) break;
            }
            return "adm:sent:" + emitted;
        } catch (Throwable ignored) {
            return "adm:error";
        }
    }

    private static String checkStudentDataBackground(Context context, SharedPreferences prefs) {
        String apiKey = prefs.getString(NativeUpdaterPlugin.PREF_API_KEY, "").trim();
        String projectId = prefs.getString(NativeUpdaterPlugin.PREF_PROJECT_ID, "").trim();
        String dbId = prefs.getString(NativeUpdaterPlugin.PREF_DB_ID, "(default)").trim();
        if (dbId.isEmpty()) dbId = "(default)";

        String studentId = prefs.getString(NativeUpdaterPlugin.PREF_STUDENT_ID, "").trim();
        String studentUid = prefs.getString(NativeUpdaterPlugin.PREF_STUDENT_UID, "").trim();
        String schoolId = prefs.getString(NativeUpdaterPlugin.PREF_SCHOOL_ID, "main_school").trim();
        if (schoolId.isEmpty()) schoolId = "main_school";
        String gradeLevel = prefs.getString(NativeUpdaterPlugin.PREF_GRADE_LEVEL, "").trim();
        String section = prefs.getString(NativeUpdaterPlugin.PREF_SECTION, "").trim();
        String refreshToken = prefs.getString(NativeUpdaterPlugin.PREF_REFRESH_TOKEN, "").trim();
        String snapshotJson = prefs.getString(NativeUpdaterPlugin.PREF_SNAPSHOT_JSON, "").trim();

        if (
            apiKey.isEmpty() ||
            projectId.isEmpty() ||
            studentId.isEmpty() ||
            refreshToken.isEmpty() ||
            snapshotJson.isEmpty()
        ) {
            return "stu:no_ctx";
        }

        try {
            JSONObject prevSnapshot = new JSONObject(snapshotJson);
            if (!studentId.equals(prevSnapshot.optString("studentId", ""))) {
                return "stu:id_mismatch";
            }

            TokenPair tokens = exchangeRefreshToken(apiKey, refreshToken);
            if (tokens == null || tokens.idToken.isEmpty()) {
                return "stu:token_fail";
            }
            if (!tokens.refreshToken.isEmpty() && !tokens.refreshToken.equals(refreshToken)) {
                prefs.edit()
                    .putString(NativeUpdaterPlugin.PREF_REFRESH_TOKEN, tokens.refreshToken)
                    .apply();
            }

            String docsParent = "projects/" + projectId + "/databases/" + dbId + "/documents";
            List<PendingAlert> alerts = new ArrayList<>();
            JSONObject nextSnapshot = new JSONObject();
            nextSnapshot.put("studentId", studentId);

            // 1. Notices
            List<DocRow> noticeDocs = runFirestoreQuery(
                docsParent,
                tokens.idToken,
                buildCollectionQuery("notices", singleFilter("studentId", studentId), 200)
            );
            JSONArray nextNoticeIds = new JSONArray();
            if (noticeDocs != null) {
                Set<String> prevNoticeSet = jsonArrayToSet(prevSnapshot.optJSONArray("unreadNoticeIds"));
                for (DocRow doc : noticeDocs) {
                    boolean isRead = getBoolField(doc.fields, "isRead", false);
                    boolean hiddenByStudent = getBoolField(doc.fields, "hiddenByStudent", false);
                    if (!isRead && !hiddenByStudent) {
                        nextNoticeIds.put(doc.id);
                        if (!prevNoticeSet.contains(doc.id)) {
                            String title = getStrField(doc.fields, "title", "");
                            String body = getStrField(doc.fields, "body", "");
                            String msg = !title.isEmpty() ? title : (!body.isEmpty() ? body : "وصل تبليغ جديد إلى حسابكِ");
                            alerts.add(
                                new PendingAlert(
                                    "notice:" + doc.id,
                                    "notices",
                                    "تبليغ جديد من الإدارة",
                                    msg
                                )
                            );
                        }
                    }
                }
            } else {
                JSONArray old = prevSnapshot.optJSONArray("unreadNoticeIds");
                nextNoticeIds = old != null ? old : new JSONArray();
            }
            nextSnapshot.put("unreadNoticeIds", nextNoticeIds);

            // 2. Grades
            List<DocRow> gradeDocs = runFirestoreQuery(
                docsParent,
                tokens.idToken,
                buildCollectionQuery("grades", singleFilter("studentId", studentId), 300)
            );
            JSONObject prevGradeSigs = prevSnapshot.optJSONObject("gradeSignatures");
            JSONObject nextGradeSigs = new JSONObject();
            if (gradeDocs != null) {
                for (DocRow doc : gradeDocs) {
                    String subject = getStrField(doc.fields, "subject", "");
                    String score = getNumStringField(doc.fields, "score", "0");
                    String maxScore = getNumStringField(doc.fields, "maxScore", "100");
                    String term = getStrField(doc.fields, "term", "");
                    String note = getStrField(doc.fields, "teacherNote", "");
                    String updatedAt = getTimestampField(doc.fields, "updatedAt");
                    String sig = subject + "|" + score + "|" + maxScore + "|" + term + "|" + note + "|" + updatedAt;
                    nextGradeSigs.put(doc.id, sig);

                    String prevSig = prevGradeSigs != null ? prevGradeSigs.optString(doc.id, null) : null;
                    if (prevSig == null) {
                        alerts.add(
                            new PendingAlert(
                                "grade:new:" + doc.id,
                                "grades",
                                "تمت إضافة درجة جديدة",
                                subject + " — " + score + "/" + maxScore
                            )
                        );
                    } else if (!prevSig.equals(sig)) {
                        alerts.add(
                            new PendingAlert(
                                "grade:upd:" + doc.id + ":" + sig,
                                "grades",
                                "تم تحديث درجة دراسية",
                                subject + " — " + score + "/" + maxScore
                            )
                        );
                    }
                }
            } else if (prevGradeSigs != null) {
                nextGradeSigs = prevGradeSigs;
            }
            nextSnapshot.put("gradeSignatures", nextGradeSigs);

            // 3. Weekly Schedule (sectionSchedules + studentSchedules)
            List<DocRow> indSchedDocs = runFirestoreQuery(
                docsParent,
                tokens.idToken,
                buildCollectionQuery("studentSchedules", singleFilter("studentId", studentId), 150)
            );
            List<DocRow> secSchedDocs =
                !schoolId.isEmpty() && !gradeLevel.isEmpty() && !section.isEmpty()
                    ? runFirestoreQuery(
                        docsParent,
                        tokens.idToken,
                        buildCollectionQuery(
                            "sectionSchedules",
                            andFilters(
                                singleFilter("schoolId", schoolId),
                                singleFilter("gradeLevel", gradeLevel),
                                singleFilter("section", section)
                            ),
                            150
                        )
                    )
                    : new ArrayList<>();

            JSONObject prevSchedSigs = prevSnapshot.optJSONObject("scheduleSignatures");
            JSONObject nextSchedSigs = new JSONObject();
            if (indSchedDocs != null && secSchedDocs != null) {
                List<DocRow> combinedSched = new ArrayList<>();
                combinedSched.addAll(secSchedDocs);
                combinedSched.addAll(indSchedDocs);
                for (DocRow doc : combinedSched) {
                    String dayOfWeek = getStrField(doc.fields, "dayOfWeek", "");
                    String periodOrder = getNumStringField(doc.fields, "periodOrder", "1");
                    String startTime = getStrField(doc.fields, "startTime", "08:00");
                    String endTime = getStrField(doc.fields, "endTime", "08:45");
                    String subject = getStrField(doc.fields, "subject", "");
                    String teacherName = getStrField(doc.fields, "teacherName", "");
                    String room = getStrField(doc.fields, "room", "");
                    String sig =
                        dayOfWeek + "|" + periodOrder + "|" + startTime + "|" + endTime + "|" +
                        subject + "|" + teacherName + "|" + room;
                    nextSchedSigs.put(doc.id, sig);

                    String prevSig = prevSchedSigs != null ? prevSchedSigs.optString(doc.id, null) : null;
                    if (prevSig == null) {
                        alerts.add(
                            new PendingAlert(
                                "schedule:new:" + doc.id,
                                "schedule",
                                "تمت إضافة حصة في الجدول",
                                subject + " · " + dayOfWeek
                            )
                        );
                    } else if (!prevSig.equals(sig)) {
                        alerts.add(
                            new PendingAlert(
                                "schedule:upd:" + doc.id + ":" + sig,
                                "schedule",
                                "تم تحديث الجدول الدراسي",
                                subject + " · " + dayOfWeek
                            )
                        );
                    }
                }
            } else if (prevSchedSigs != null) {
                nextSchedSigs = prevSchedSigs;
            }
            nextSnapshot.put("scheduleSignatures", nextSchedSigs);

            // 4. Schedule Images (school, grade, section, student)
            Map<String, DocRow> imgsMap = queryScopedResources(
                docsParent,
                tokens.idToken,
                "scheduleImages",
                schoolId,
                gradeLevel,
                section,
                studentId,
                60
            );
            JSONArray nextImgIds = new JSONArray();
            if (imgsMap != null) {
                Set<String> prevImgSet = jsonArrayToSet(prevSnapshot.optJSONArray("scheduleImageIds"));
                for (DocRow img : imgsMap.values()) {
                    nextImgIds.put(img.id);
                    if (!prevImgSet.contains(img.id)) {
                        String title = getStrField(img.fields, "title", "");
                        String orig = getStrField(img.fields, "originalName", "");
                        String msg = !title.isEmpty() ? title : (!orig.isEmpty() ? orig : "جدول دراسي جديد");
                        alerts.add(
                            new PendingAlert(
                                "schedule-img:" + img.id,
                                "schedule",
                                "تمت إضافة صورة جدول جديدة",
                                msg
                            )
                        );
                    }
                }
            } else {
                JSONArray old = prevSnapshot.optJSONArray("scheduleImageIds");
                nextImgIds = old != null ? old : new JSONArray();
            }
            nextSnapshot.put("scheduleImageIds", nextImgIds);

            // 5. Exams (only diff if prevSnapshot had examSignatures)
            if (prevSnapshot.has("examSignatures")) {
                List<DocRow> examDocs = runFirestoreQuery(
                    docsParent,
                    tokens.idToken,
                    buildCollectionQuery("exams", singleFilter("studentId", studentId), 150)
                );
                JSONObject prevExamSigs = prevSnapshot.optJSONObject("examSignatures");
                JSONObject nextExamSigs = new JSONObject();
                if (examDocs != null) {
                    for (DocRow doc : examDocs) {
                        String subject = getStrField(doc.fields, "subject", "");
                        String examDate = getStrField(doc.fields, "examDate", "");
                        String examTime = getStrField(doc.fields, "examTime", "");
                        String hall = getStrField(doc.fields, "hall", "");
                        String syllabus = getStrField(doc.fields, "syllabus", "");
                        String sig = subject + "|" + examDate + "|" + examTime + "|" + hall + "|" + syllabus;
                        nextExamSigs.put(doc.id, sig);

                        String prevSig = prevExamSigs != null ? prevExamSigs.optString(doc.id, null) : null;
                        String when = examDate + (examTime.isEmpty() ? "" : " (" + examTime + ")");
                        if (prevSig == null) {
                            alerts.add(
                                new PendingAlert(
                                    "exam:new:" + doc.id,
                                    "exams",
                                    "تمت إضافة موعد امتحان جديد",
                                    subject + " · " + when
                                )
                            );
                        } else if (!prevSig.equals(sig)) {
                            alerts.add(
                                new PendingAlert(
                                    "exam:upd:" + doc.id + ":" + sig,
                                    "exams",
                                    "تم تحديث موعد امتحان",
                                    subject + " · " + when
                                )
                            );
                        }
                    }
                } else if (prevExamSigs != null) {
                    nextExamSigs = prevExamSigs;
                }
                nextSnapshot.put("examSignatures", nextExamSigs);
            }

            // 6. School Files (only diff if prevSnapshot had fileSignatures)
            if (prevSnapshot.has("fileSignatures")) {
                Map<String, DocRow> filesMap = queryScopedResources(
                    docsParent,
                    tokens.idToken,
                    "schoolFiles",
                    schoolId,
                    gradeLevel,
                    section,
                    studentId,
                    100
                );
                JSONObject prevFileSigs = prevSnapshot.optJSONObject("fileSignatures");
                JSONObject nextFileSigs = new JSONObject();
                if (filesMap != null) {
                    for (DocRow f : filesMap.values()) {
                        String title = getStrField(f.fields, "title", "");
                        String orig = getStrField(f.fields, "originalName", "");
                        String fileSize = getNumStringField(f.fields, "fileSize", "0");
                        String createdAt = getTimestampField(f.fields, "createdAt");
                        String sig = title + "|" + orig + "|" + fileSize + "|" + createdAt;
                        nextFileSigs.put(f.id, sig);

                        String prevSig = prevFileSigs != null ? prevFileSigs.optString(f.id, null) : null;
                        if (prevSig == null || !prevSig.equals(sig)) {
                            String msg = !title.isEmpty() ? title : (!orig.isEmpty() ? orig : "ملف دراسي جديد");
                            alerts.add(
                                new PendingAlert(
                                    "file:" + f.id + ":" + sig,
                                    "files",
                                    "تمت إضافة ملف تعليمي جديد",
                                    msg
                                )
                            );
                        }
                    }
                } else if (prevFileSigs != null) {
                    nextFileSigs = prevFileSigs;
                }
                nextSnapshot.put("fileSignatures", nextFileSigs);
            }

            // 7. Direct Messages (unread admin replies)
            if (prevSnapshot.has("unreadMessageIds")) {
                List<DocRow> msgDocs = runFirestoreQuery(
                    docsParent,
                    tokens.idToken,
                    buildCollectionQuery("directMessages", singleFilter("studentId", studentId), 200)
                );
                JSONArray nextMsgIds = new JSONArray();
                if (msgDocs != null) {
                    Set<String> prevMsgSet = jsonArrayToSet(prevSnapshot.optJSONArray("unreadMessageIds"));
                    for (DocRow m : msgDocs) {
                        String senderRole = getStrField(m.fields, "senderRole", "student");
                        boolean isReadByStudent = getBoolField(m.fields, "isReadByStudent", false);
                        boolean hiddenByStudent = getBoolField(m.fields, "hiddenByStudent", false);
                        if ("admin".equals(senderRole) && !isReadByStudent && !hiddenByStudent) {
                            nextMsgIds.put(m.id);
                            if (!prevMsgSet.contains(m.id)) {
                                String adminName = getStrField(m.fields, "recipientAdminName", "");
                                if (adminName.isEmpty()) adminName = "الإدارة";
                                String subject = getStrField(m.fields, "subject", "");
                                String body = getStrField(m.fields, "body", "");
                                if (body.length() > 72) body = body.substring(0, 72);
                                String msg = !subject.isEmpty()
                                    ? subject + " — " + body
                                    : (!body.isEmpty() ? body : "وصلت رسالة جديدة إليكِ");
                                alerts.add(
                                    new PendingAlert(
                                        "message:" + m.id,
                                        "messages",
                                        "رد جديد من " + adminName,
                                        msg
                                    )
                                );
                            }
                        }
                    }
                } else {
                    JSONArray old = prevSnapshot.optJSONArray("unreadMessageIds");
                    nextMsgIds = old != null ? old : new JSONArray();
                }
                nextSnapshot.put("unreadMessageIds", nextMsgIds);
            }

            // 8. Birthday Greetings (only if prevSnapshot has birthdayGreetingIds)
            if (prevSnapshot.has("birthdayGreetingIds")) {
                List<DocRow> bdayDocs = runFirestoreQuery(
                    docsParent + "/birthdayCelebrations/" + studentId,
                    tokens.idToken,
                    buildCollectionQuery("greetings", null, 200)
                );
                JSONArray nextBdayIds = new JSONArray();
                if (bdayDocs != null) {
                    Set<String> prevBdaySet = jsonArrayToSet(prevSnapshot.optJSONArray("birthdayGreetingIds"));
                    for (DocRow g : bdayDocs) {
                        String senderRole = getStrField(g.fields, "senderRole", "student");
                        String senderUid = getStrField(g.fields, "senderUid", "");
                        boolean incoming = "admin".equals(senderRole) || studentUid.isEmpty() || !studentUid.equals(senderUid);
                        if (!incoming) continue;

                        nextBdayIds.put(g.id);
                        if (!prevBdaySet.contains(g.id)) {
                            String senderName = getStrField(g.fields, "senderName", "");
                            String message = getStrField(g.fields, "message", "");
                            if (message.length() > 72) message = message.substring(0, 72);
                            alerts.add(
                                new PendingAlert(
                                    "birthday:" + g.id,
                                    "profile",
                                    "تهنئة جديدة بمناسبة عيد ميلادكِ",
                                    (!senderName.isEmpty() ? senderName + ": " : "") + message
                                )
                            );
                        }
                    }
                } else {
                    JSONArray old = prevSnapshot.optJSONArray("birthdayGreetingIds");
                    nextBdayIds = old != null ? old : new JSONArray();
                }
                nextSnapshot.put("birthdayGreetingIds", nextBdayIds);
            }

            // Confirm user didn't sign out mid-sync before persisting nextSnapshot & notifying
            String currentStudentId = prefs.getString(NativeUpdaterPlugin.PREF_STUDENT_ID, "").trim();
            if (!studentId.equals(currentStudentId)) {
                return "stu:signed_out";
            }

            boolean hasSuccessfulQuery =
                noticeDocs != null ||
                gradeDocs != null ||
                (indSchedDocs != null && secSchedDocs != null) ||
                imgsMap != null ||
                nextSnapshot.has("examSignatures") ||
                nextSnapshot.has("fileSignatures") ||
                nextSnapshot.has("unreadMessageIds") ||
                nextSnapshot.has("birthdayGreetingIds");
            if (hasSuccessfulQuery) {
                prefs.edit()
                    .putString(NativeUpdaterPlugin.PREF_SNAPSHOT_JSON, nextSnapshot.toString())
                    .apply();
            }

            if (alerts.isEmpty()) {
                return hasSuccessfulQuery ? "stu:ok:0" : "stu:net_wait";
            }

            int emitted = 0;
            for (PendingAlert alert : alerts) {
                int notifId = ALERT_NOTIFICATION_BASE_ID + Math.abs(alert.dedupeId.hashCode() % 10000);
                postSystemNotification(
                    context,
                    CHANNEL_ALERTS,
                    "تنبيهات بوابة المتفوقات",
                    notifId,
                    alert.title,
                    alert.message,
                    alert.targetTab,
                    null,
                    true
                );
                emitted++;
                if (emitted >= 5) break;
            }
            return "stu:sent:" + emitted;
        } catch (Throwable ignored) {
            return "stu:error";
        }
    }

    private static Map<String, DocRow> queryScopedResources(
        String docsParent,
        String idToken,
        String collectionId,
        String schoolId,
        String gradeLevel,
        String section,
        String studentId,
        int limit
    ) {
        if (schoolId.isEmpty()) return null;

        List<DocRow> schoolDocs = runFirestoreQuery(
            docsParent,
            idToken,
            buildCollectionQuery(
                collectionId,
                andFilters(
                    singleFilter("schoolId", schoolId),
                    singleFilter("targetScope", "school")
                ),
                limit
            )
        );
        List<DocRow> studentDocs = runFirestoreQuery(
            docsParent,
            idToken,
            buildCollectionQuery(
                collectionId,
                andFilters(
                    singleFilter("schoolId", schoolId),
                    singleFilter("targetScope", "student"),
                    singleFilter("targetStudentId", studentId)
                ),
                limit
            )
        );
        if (schoolDocs == null || studentDocs == null) {
            return null;
        }

        Map<String, DocRow> merged = new HashMap<>();
        for (DocRow d : schoolDocs) merged.put(d.id, d);
        for (DocRow d : studentDocs) merged.put(d.id, d);

        if (!gradeLevel.isEmpty()) {
            List<DocRow> gradeDocs = runFirestoreQuery(
                docsParent,
                idToken,
                buildCollectionQuery(
                    collectionId,
                    andFilters(
                        singleFilter("schoolId", schoolId),
                        singleFilter("targetScope", "grade"),
                        singleFilter("targetGrade", gradeLevel)
                    ),
                    limit
                )
            );
            if (gradeDocs == null) return null;
            for (DocRow d : gradeDocs) merged.put(d.id, d);

            if (!section.isEmpty()) {
                List<DocRow> secDocs = runFirestoreQuery(
                    docsParent,
                    idToken,
                    buildCollectionQuery(
                        collectionId,
                        andFilters(
                            singleFilter("schoolId", schoolId),
                            singleFilter("targetScope", "section"),
                            singleFilter("targetGrade", gradeLevel),
                            singleFilter("targetSection", section)
                        ),
                        limit
                    )
                );
                if (secDocs == null) return null;
                for (DocRow d : secDocs) merged.put(d.id, d);
            }
        }
        return merged;
    }

    private static JSONObject buildCollectionQuery(String collectionId, JSONObject whereClause, int limit) {
        try {
            JSONObject q = new JSONObject();
            JSONArray from = new JSONArray();
            JSONObject col = new JSONObject();
            col.put("collectionId", collectionId);
            from.put(col);
            q.put("from", from);
            if (whereClause != null) {
                q.put("where", whereClause);
            }
            q.put("limit", limit);
            JSONObject root = new JSONObject();
            root.put("structuredQuery", q);
            return root;
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private static JSONObject singleFilter(String fieldPath, String value) {
        try {
            JSONObject fieldFilter = new JSONObject();
            fieldFilter.put("field", new JSONObject().put("fieldPath", fieldPath));
            fieldFilter.put("op", "EQUAL");
            fieldFilter.put("value", new JSONObject().put("stringValue", value));
            return new JSONObject().put("fieldFilter", fieldFilter);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private static JSONObject andFilters(JSONObject... filters) {
        try {
            JSONArray arr = new JSONArray();
            for (JSONObject f : filters) {
                if (f != null) arr.put(f);
            }
            JSONObject comp = new JSONObject();
            comp.put("op", "AND");
            comp.put("filters", arr);
            return new JSONObject().put("compositeFilter", comp);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private static List<DocRow> runFirestoreQuery(
        String parentPath,
        String idToken,
        JSONObject structuredQueryBody
    ) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://firestore.googleapis.com/v1/" + parentPath + ":runQuery");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("Authorization", "Bearer " + idToken);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

            byte[] payload = structuredQueryBody.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                return null;
            }
            String responseText = readStream(conn.getInputStream());
            JSONArray rows = new JSONArray(responseText);
            List<DocRow> result = new ArrayList<>();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row == null) continue;
                JSONObject doc = row.optJSONObject("document");
                if (doc == null) continue;
                String name = doc.optString("name", "");
                int slashIdx = name.lastIndexOf('/');
                if (slashIdx < 0 || slashIdx == name.length() - 1) continue;
                String id = name.substring(slashIdx + 1);
                JSONObject fields = doc.optJSONObject("fields");
                result.add(new DocRow(id, fields != null ? fields : new JSONObject()));
            }
            return result;
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static TokenPair exchangeRefreshToken(String apiKey, String refreshToken) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(
                "https://securetoken.googleapis.com/v1/token?key=" +
                URLEncoder.encode(apiKey, "UTF-8")
            );
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");

            String body =
                "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refreshToken, "UTF-8");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                return null;
            }
            JSONObject json = new JSONObject(readStream(conn.getInputStream()));
            String idToken = json.optString("id_token", "").trim();
            String nextRefresh = json.optString("refresh_token", "").trim();
            if (idToken.isEmpty()) return null;
            return new TokenPair(idToken, nextRefresh);
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static String readStream(InputStream stream) throws Exception {
        try (BufferedInputStream bis = new BufferedInputStream(stream);
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = bis.read(buf)) != -1) {
                baos.write(buf, 0, n);
            }
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    public static void ensureAlertChannelsCreated(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            // Remove old pinned foreground-service channel so no persistent monitor entry remains
            try {
                manager.cancel(LEGACY_MONITOR_NOTIFICATION_ID);
                manager.deleteNotificationChannel(LEGACY_MONITOR_CHANNEL_ID);
            } catch (Throwable ignored) {
            }

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);

            NotificationChannel alertsChannel = new NotificationChannel(
                CHANNEL_ALERTS,
                "تنبيهات بوابة المتفوقات",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertsChannel.setDescription(
                "إشعارات منبثقة للدرجات والتبليغات والامتحانات والملفات والجداول والرسائل"
            );
            alertsChannel.enableVibration(true);
            alertsChannel.setVibrationPattern(HEADS_UP_VIBRATE_PATTERN);
            alertsChannel.enableLights(true);
            alertsChannel.setShowBadge(true);
            alertsChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            if (soundUri != null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                alertsChannel.setSound(soundUri, attrs);
            }
            manager.createNotificationChannel(alertsChannel);

            NotificationChannel updatesChannel = new NotificationChannel(
                CHANNEL_UPDATES,
                "تحديثات التطبيق",
                NotificationManager.IMPORTANCE_HIGH
            );
            updatesChannel.setDescription("إشعارات منبثقة فور توفر إصدار أحدث للتطبيق");
            updatesChannel.enableVibration(true);
            updatesChannel.setVibrationPattern(HEADS_UP_VIBRATE_PATTERN);
            updatesChannel.enableLights(true);
            updatesChannel.setShowBadge(true);
            updatesChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            if (soundUri != null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                updatesChannel.setSound(soundUri, attrs);
            }
            manager.createNotificationChannel(updatesChannel);
        } catch (Throwable ignored) {
        }
    }

    public static boolean postSystemNotification(
        Context context,
        String channelId,
        String channelName,
        int notificationId,
        String title,
        String body,
        String targetTab,
        String action,
        boolean autoCancel
    ) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                int perm = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                );
                if (perm != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }

            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) {
                return false;
            }

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            boolean isUpdate = "open_update".equals(action) || CHANNEL_UPDATES.equals(channelId);
            ensureAlertChannelsCreated(context);

            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_CLEAR_TOP |
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            if (targetTab != null && !targetTab.isEmpty()) {
                launchIntent.putExtra("targetTab", targetTab);
            }
            if (action != null && !action.isEmpty()) {
                launchIntent.putExtra("action", action);
            }

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                notificationId,
                launchIntent,
                piFlags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
                .setSmallIcon(R.drawable.ic_stat_notification)
                .setContentTitle(title)
                .setContentText(body)
                .setTicker(title + ": " + body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setOnlyAlertOnce(false)
                .setOngoing(false)
                .setCategory(
                    isUpdate
                        ? NotificationCompat.CATEGORY_RECOMMENDATION
                        : NotificationCompat.CATEGORY_MESSAGE
                )
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setVibrate(HEADS_UP_VIBRATE_PATTERN)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent);
            if (soundUri != null) {
                builder.setSound(soundUri);
            }

            manager.notify(notificationId, builder.build());
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static Set<String> jsonArrayToSet(JSONArray arr) {
        Set<String> out = new HashSet<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            String v = arr.optString(i, "");
            if (!v.isEmpty()) out.add(v);
        }
        return out;
    }

    private static String getStrField(JSONObject fields, String key, String fallback) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return fallback;
        if (f.has("stringValue")) return f.optString("stringValue", fallback);
        return fallback;
    }

    private static boolean getBoolField(JSONObject fields, String key, boolean fallback) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return fallback;
        if (f.has("booleanValue")) return f.optBoolean("booleanValue", fallback);
        return fallback;
    }

    private static String getNumStringField(JSONObject fields, String key, String fallback) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return fallback;
        if (f.has("integerValue")) {
            return f.optString("integerValue", fallback);
        }
        if (f.has("doubleValue")) {
            double d = f.optDouble("doubleValue", Double.NaN);
            if (!Double.isNaN(d)) {
                if (d == Math.rint(d) && Math.abs(d) < 1e15) {
                    return Long.toString((long) d);
                }
                return Double.toString(d);
            }
        }
        return fallback;
    }

    private static String getTimestampField(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return "";
        if (f.has("timestampValue")) {
            return normalizeTimestampToJsIso(f.optString("timestampValue", ""));
        }
        if (f.has("stringValue")) {
            return f.optString("stringValue", "");
        }
        return "";
    }

    /**
     * Converts Firestore REST timestampValue ("2026-12-20T14:58:00.123456Z" or "...Z")
     * to match JS Date.prototype.toISOString() ("yyyy-MM-ddTHH:mm:ss.SSSZ").
     */
    private static String normalizeTimestampToJsIso(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "";
        String s = raw.trim();
        Matcher m = Pattern.compile(
            "^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2})(?:\\.(\\d+))?Z$"
        ).matcher(s);
        if (!m.matches()) {
            return s;
        }
        String base = m.group(1);
        String frac = m.group(2);
        if (frac == null || frac.isEmpty()) {
            return base + ".000Z";
        }
        while (frac.length() < 3) {
            frac = frac + "0";
        }
        return base + "." + frac.substring(0, 3) + "Z";
    }

    private static final class TokenPair {
        final String idToken;
        final String refreshToken;

        TokenPair(String idToken, String refreshToken) {
            this.idToken = idToken;
            this.refreshToken = refreshToken;
        }
    }

    private static final class DocRow {
        final String id;
        final JSONObject fields;

        DocRow(String id, JSONObject fields) {
            this.id = id;
            this.fields = fields;
        }
    }

    private static final class PendingAlert {
        final String dedupeId;
        final String targetTab;
        final String title;
        final String message;

        PendingAlert(String dedupeId, String targetTab, String title, String message) {
            this.dedupeId = dedupeId;
            this.targetTab = targetTab;
            this.title = title;
            this.message = message;
        }
    }
}
