package iq.edu.abu_edwad_baneen

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

@SuppressLint("CustomSplashScreen")
class SplashActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (!PackageIntegrity.isAuthentic(this)) {
            AlertDialog.Builder(this)
                .setTitle("تنبيه أمني")
                .setMessage("تم إيقاف التطبيق لأن هوية الحزمة الرسمية قد تم تعديلها.")
                .setCancelable(false)
                .setPositiveButton("إغلاق") { _, _ -> finishAffinity() }
                .show()
            return
        }

        setContentView(R.layout.activity_splash)

        findViewById<TextView>(R.id.tvCreditEn).text = getString(R.string.credit_en)

        Handler(Looper.getMainLooper()).postDelayed({
            startActivity(Intent(this, MainActivity::class.java))
            finish()
        }, 1600)
    }
}
