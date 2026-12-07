package iq.edu.abu_edwad_baneen

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.security.MessageDigest

object PackageIntegrity {

    private const val EXPECTED_PACKAGE_ID = "iq.edu.abu_edwad_baneen"

    // SHA-256 of "iq.edu.abu_edwad_baneen"
    private const val EXPECTED_PACKAGE_HASH =
        "f1269f69b862c0510ed92ddef74329ff2e6963bd8be4b3004153a54b6200e7c3"

    fun isAuthentic(context: Context): Boolean {
        val currentPkg = context.packageName
        if (currentPkg != EXPECTED_PACKAGE_ID || BuildConfig.APPLICATION_ID != EXPECTED_PACKAGE_ID) {
            return false
        }
        val digest = sha256Hex(currentPkg)
        return digest == EXPECTED_PACKAGE_HASH && currentPkg == BuildConfig.CANONICAL_PACKAGE_ID
    }

    fun encryptedPrefs(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                "mutafaweqat_secure_vault",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Exception) {
            context.getSharedPreferences("mutafaweqat_fallback_vault", Context.MODE_PRIVATE)
        }
    }

    private fun sha256Hex(value: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }
    }
}
