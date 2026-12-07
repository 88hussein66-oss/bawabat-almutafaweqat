package iq.edu.abu_edwad_baneen

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

object UpdateManager {

    fun checkForAppUpdate(activity: AppCompatActivity, baseUrl: String) {
        thread {
            var conn: HttpURLConnection? = null
            try {
                val url = URL("$baseUrl/api/app/version")
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 7000
                    readTimeout = 7000
                    setRequestProperty("Cache-Control", "no-store")
                    setRequestProperty("X-Requested-With", "AbuEdwadBaneen-Client")
                }

                if (conn.responseCode != 200) return@thread
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)

                val prefs = PackageIntegrity.encryptedPrefs(activity)
                prefs.edit().putString("last_server_build", json.optString("buildId", "")).apply()

                val androidObj = json.optJSONObject("android") ?: return@thread
                val latestCode = androidObj.optInt("latestVersionCode", BuildConfig.VERSION_CODE)
                val latestName = androidObj.optString("latestVersionName", BuildConfig.VERSION_NAME)
                val storeUrl = androidObj.optString("apkUrl", "").trim()
                val notes = androidObj.optString(
                    "releaseNotes",
                    "تحديث رسمي متاح عبر المتجر مع الحفاظ الكامل على جميع بياناتك وحساباتك."
                )

                if (latestCode > BuildConfig.VERSION_CODE && storeUrl.startsWith("https://play.google.com/")) {
                    Handler(Looper.getMainLooper()).post {
                        if (!activity.isFinishing && !activity.isDestroyed) {
                            showStoreUpdatePrompt(activity, latestName, notes, storeUrl)
                        }
                    }
                }
            } catch (_: Exception) {
                // تجاهل أخطاء الشبكة العابرة دون إزعاج المستخدم
            } finally {
                conn?.disconnect()
            }
        }
    }

    fun resumePendingUpdateIfReady(@Suppress("UNUSED_PARAMETER") activity: AppCompatActivity) {
        // التحديثات الفورية للمحتوى والواجهة تتم أونلاين داخل البوابة تلقائياً
    }

    private fun showStoreUpdatePrompt(
        activity: AppCompatActivity,
        versionName: String,
        notes: String,
        storeUrl: String
    ) {
        AlertDialog.Builder(activity)
            .setTitle("يتوفر تحديث رسمي ($versionName)")
            .setMessage(notes)
            .setPositiveButton("تحديث من المتجر") { _, _ ->
                try {
                    val marketIntent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("market://details?id=${activity.packageName}")
                    )
                    activity.startActivity(marketIntent)
                } catch (_: Exception) {
                    try {
                        activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(storeUrl)))
                    } catch (_: Exception) {
                        // ignore if store app unavailable
                    }
                }
            }
            .setNegativeButton("لاحقاً", null)
            .show()
    }
}
