package iq.edu.abu_edwad_baneen

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.InputType
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var activePortalHost: String = ""

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback ?: return@registerForActivityResult
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            callback.onReceiveValue(uris)
            filePathCallback = null
        }

    inner class BlobDownloadBridge {
        @JavascriptInterface
        fun saveBase64File(base64DataUrl: String, fileName: String, mimeType: String) {
            try {
                val cleanName = fileName.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "mutafaweqat_file" }
                val base64Content = if (base64DataUrl.contains(",")) {
                    base64DataUrl.substringAfter(",")
                } else {
                    base64DataUrl
                }
                val bytes = Base64.decode(base64Content, Base64.DEFAULT)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                        put(MediaStore.Downloads.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val resolver = contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    }
                } else {
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, cleanName)).use { it.write(bytes) }
                }

                runOnUiThread {
                    Toast.makeText(this@MainActivity, "تم حفظ الملف: $cleanName", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "تعذر حفظ الملف", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (!PackageIntegrity.isAuthentic(this)) {
            AlertDialog.Builder(this)
                .setTitle("تم إيقاف البرنامج أمنياً")
                .setMessage("هوية الحزمة غير مطابقة للتطبيق الرسمي.")
                .setCancelable(false)
                .setPositiveButton("خروج") { _, _ -> finishAffinity() }
                .show()
            return
        }

        setContentView(R.layout.activity_main)

        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.portalWebView)

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString BawabatAlMutafaweqatAndroid/${BuildConfig.VERSION_NAME}"
        }

        webView.addJavascriptInterface(BlobDownloadBridge(), "AndroidBlobBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                val host = uri.host?.lowercase() ?: ""

                if (scheme == "mailto" || scheme == "tel" ||
                    host.contains("whatsapp.com") || host.contains("wa.me") ||
                    (scheme == "https" && activePortalHost.isNotEmpty() &&
                        host != activePortalHost && !host.endsWith(".$activePortalHost"))
                ) {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: Exception) {
                        Toast.makeText(this@MainActivity, "تعذر فتح الرابط الخارجي", Toast.LENGTH_SHORT).show()
                    }
                    return true
                }
                return false
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    // Never display the hosting URL in WebView error pages
                    view?.loadDataWithBaseURL(
                        null,
                        "<html dir='rtl' lang='ar'><body style='font-family:sans-serif;text-align:center;padding:40px;background:#f8fafc;color:#0f172a'><h3>تعذر الاتصال بالبوابة</h3><p>يرجى التحقق من اتصال الإنترنت ثم السحب للتحديث.</p></body></html>",
                        "text/html; charset=utf-8",
                        "UTF-8",
                        null
                    )
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                swipeRefresh.isRefreshing = false
                CookieManager.getInstance().flush()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent()
                        ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                        }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
                if (url.startsWith("blob:")) {
                    val safeUrl = JSONObject.quote(url)
                    val safeName = JSONObject.quote(fileName)
                    val safeMime = JSONObject.quote(mimetype ?: "application/octet-stream")
                    val js = """
                        (function() {
                          fetch($safeUrl).then(function(r) { return r.blob(); }).then(function(blob) {
                            var reader = new FileReader();
                            reader.onloadend = function() {
                              if (window.AndroidBlobBridge && typeof reader.result === 'string') {
                                window.AndroidBlobBridge.saveBase64File(reader.result, $safeName, $safeMime);
                              }
                            };
                            reader.readAsDataURL(blob);
                          });
                        })();
                    """.trimIndent()
                    webView.evaluateJavascript(js, null)
                    return@setDownloadListener
                }

                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimetype)
                    addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url))
                    addRequestHeader("User-Agent", userAgent)
                    setTitle(fileName)
                    setDescription("جاري تنزيل الملف من بوابة المتفوقات")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(req)
                Toast.makeText(this, "بدأ تنزيل: $fileName", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) {
                Toast.makeText(this, "تعذر تنزيل الملف", Toast.LENGTH_SHORT).show()
            }
        }

        swipeRefresh.setOnRefreshListener {
            webView.reload()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        val resolvedBaseUrl = EndpointVault.resolvePortalUrl(this)
        if (resolvedBaseUrl != null) {
            activePortalHost = Uri.parse(resolvedBaseUrl).host?.lowercase() ?: ""
            if (savedInstanceState != null) {
                webView.restoreState(savedInstanceState)
            } else {
                webView.loadUrl(resolvedBaseUrl, mapOf("Referer" to ""))
            }
            UpdateManager.checkForAppUpdate(this, resolvedBaseUrl)
        } else {
            promptForSealedEndpoint()
        }
    }

    private fun promptForSealedEndpoint() {
        val input = EditText(this).apply {
            hint = "mtf1...."
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        }
        AlertDialog.Builder(this)
            .setTitle("تفعيل الاتصال المشفر")
            .setMessage("يرجى إدخال رمز التفعيل المشفر الصادر من لوحة الإدارة:")
            .setView(input)
            .setCancelable(false)
            .setPositiveButton("تفعيل") { _, _ ->
                val token = input.text.toString().trim()
                if (EndpointVault.saveSealedToken(this, token)) {
                    val resolved = EndpointVault.resolvePortalUrl(this)
                    if (resolved != null) {
                        activePortalHost = Uri.parse(resolved).host?.lowercase() ?: ""
                        webView.loadUrl(resolved, mapOf("Referer" to ""))
                        UpdateManager.checkForAppUpdate(this, resolved)
                        return@setPositiveButton
                    }
                }
                Toast.makeText(this, "الرمز المشفر غير صالح", Toast.LENGTH_SHORT).show()
                promptForSealedEndpoint()
            }
            .show()
    }

    override fun onResume() {
        super.onResume()
        UpdateManager.resumePendingUpdateIfReady(this)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }
}
