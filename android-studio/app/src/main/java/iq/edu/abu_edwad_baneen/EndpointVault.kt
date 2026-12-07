package iq.edu.abu_edwad_baneen

import android.content.Context
import android.net.Uri
import java.security.MessageDigest

object EndpointVault {
    private const val PACKAGE_NAME = "abu_edwad_baneen"
    private const val PACKAGE_ID = "iq.edu.abu_edwad_baneen"
    private const val PACKAGE_SHA256 =
        "9c838b3a9325744b0a7a476cf7d00d6e736d36066ce3f12438c8ba3a721b6fcf"
    private const val PREFS_KEY_SEALED_ENDPOINT = "sealed_portal_endpoint"

    private const val SEAL_DOMAIN = "$PACKAGE_NAME::$PACKAGE_ID::$PACKAGE_SHA256"

    private fun sha256Bytes(input: String): ByteArray {
        return MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
    }

    private fun sha256Hex(input: String): String {
        return sha256Bytes(input).joinToString("") { "%02x".format(it) }
    }

    private fun hexToBytes(hex: String): ByteArray? {
        if (hex.length % 2 != 0 || !hex.matches(Regex("^[0-9a-fA-F]+$"))) return null
        return ByteArray(hex.length / 2) { idx ->
            hex.substring(idx * 2, idx * 2 + 2).toInt(16).toByte()
        }
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.length != b.length) return false
        var diff = 0
        for (i in a.indices) {
            diff = diff or (a[i].code xor b[i].code)
        }
        return diff == 0
    }

    fun unseal(sealedToken: String?): String? {
        if (sealedToken.isNullOrBlank()) return null
        val parts = sealedToken.trim().split('.')
        if (parts.size != 4 || parts[0] != "mtf1") return null
        val nonce = parts[1].lowercase()
        val cipherHex = parts[2].lowercase()
        val macHex = parts[3].lowercase()
        if (!nonce.matches(Regex("^[0-9a-f]{16,32}$")) ||
            !macHex.matches(Regex("^[0-9a-f]{32}$"))
        ) {
            return null
        }

        val expectedMac = sha256Hex("$SEAL_DOMAIN::mac::$nonce::$cipherHex").substring(0, 32)
        if (!constantTimeEquals(macHex, expectedMac)) return null

        val cipherBytes = hexToBytes(cipherHex) ?: return null
        val plain = ByteArray(cipherBytes.size)
        var blockIdx = 0
        while (blockIdx * 32 < cipherBytes.size) {
            val keyBlock = sha256Bytes("$SEAL_DOMAIN::ks::$nonce::$blockIdx")
            val start = blockIdx * 32
            val end = minOf(start + 32, cipherBytes.size)
            for (i in start until end) {
                plain[i] = (cipherBytes[i].toInt() xor keyBlock[i - start].toInt()).toByte()
            }
            blockIdx += 1
        }

        return try {
            val raw = String(plain, Charsets.UTF_8).trim().trimEnd('/')
            val uri = Uri.parse(raw)
            val scheme = uri.scheme?.lowercase()
            val host = uri.host
            if ((scheme == "https" || scheme == "http") && !host.isNullOrBlank()) {
                "$scheme://${uri.encodedAuthority}"
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun saveSealedToken(context: Context, sealedToken: String): Boolean {
        if (unseal(sealedToken) == null) return false
        PackageIntegrity.encryptedPrefs(context)
            .edit()
            .putString(PREFS_KEY_SEALED_ENDPOINT, sealedToken.trim())
            .apply()
        return true
    }

    fun resolvePortalUrl(context: Context): String? {
        val fromBuild = BuildConfig.SEALED_PORTAL_ENDPOINT.trim()
        if (fromBuild.isNotEmpty()) {
            val decoded = unseal(fromBuild)
            if (decoded != null) return decoded
        }
        val fromAsset = try {
            context.assets.open("cfg.dat").bufferedReader(Charsets.UTF_8).use { it.readText().trim() }
        } catch (_: Exception) {
            null
        }
        if (!fromAsset.isNullOrEmpty()) {
            val decoded = unseal(fromAsset)
            if (decoded != null) return decoded
        }
        val fromPrefs = PackageIntegrity.encryptedPrefs(context)
            .getString(PREFS_KEY_SEALED_ENDPOINT, null)
        return unseal(fromPrefs)
    }
}
