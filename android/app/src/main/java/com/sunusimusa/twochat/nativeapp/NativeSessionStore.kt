package com.sunusimusa.twochat.nativeapp

import android.content.Context
import android.os.Build
import android.security.KeyPairGeneratorSpec
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Calendar
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.security.auth.x500.X500Principal

/**
 * Stores the API session token encrypted at rest.
 *
 * API 23+: AES-GCM key is generated and retained directly by Android Keystore.
 * API 21-22: a random AES key encrypts the token with GCM; its bytes are wrapped
 * by an RSA key pair whose private key is retained by Android Keystore.
 *
 * The API 21-22 fallback never stores the plaintext token or plaintext AES key.
 */
internal object NativeSessionStore {
    private const val PREFS = "twochat_secure_session"
    private const val TOKEN_KEY = "encrypted_access_token"
    private const val USERNAME_KEY = "session_username"
    private const val IV_KEY = "token_iv"
    private const val WRAPPED_KEY_KEY = "wrapped_session_key"

    private const val AES_KEY_ALIAS = "twochat_native_session_aes"
    private const val RSA_KEY_ALIAS = "twochat_native_session_rsa"
    private const val ANDROID_KEY_STORE = "AndroidKeyStore"
    private const val AES_TRANSFORMATION = "AES/GCM/NoPadding"
    private const val RSA_TRANSFORMATION = "RSA/ECB/OAEPWithSHA-1AndMGF1Padding"
    private const val GCM_TAG_BITS = 128

    fun save(context: Context, token: String, username: String): Boolean {
        if (token.isBlank() || username.isBlank()) return false
        return runCatching {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val encryptedToken: ByteArray
            val iv: ByteArray
            val wrappedKey: String?

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val cipher = Cipher.getInstance(AES_TRANSFORMATION)
                cipher.init(Cipher.ENCRYPT_MODE, getOrCreateAesKey())
                encryptedToken = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
                iv = cipher.iv
                wrappedKey = null
            } else {
                val aesKeyGenerator = KeyGenerator.getInstance("AES")
                aesKeyGenerator.init(128, SecureRandom())
                val temporaryAesKey = aesKeyGenerator.generateKey()
                val cipher = Cipher.getInstance(AES_TRANSFORMATION)
                cipher.init(Cipher.ENCRYPT_MODE, temporaryAesKey)
                encryptedToken = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
                iv = cipher.iv

                val wrappingCipher = Cipher.getInstance(RSA_TRANSFORMATION)
                wrappingCipher.init(Cipher.ENCRYPT_MODE, getOrCreateRsaPublicKey(context))
                wrappedKey = Base64.encodeToString(
                    wrappingCipher.doFinal(temporaryAesKey.encoded),
                    Base64.NO_WRAP
                )
            }

            prefs.edit()
                .putString(TOKEN_KEY, Base64.encodeToString(encryptedToken, Base64.NO_WRAP))
                .putString(IV_KEY, Base64.encodeToString(iv, Base64.NO_WRAP))
                .putString(USERNAME_KEY, username)
                .apply {
                    if (wrappedKey == null) remove(WRAPPED_KEY_KEY)
                    else putString(WRAPPED_KEY_KEY, wrappedKey)
                }
                .commit()
        }.getOrDefault(false)
    }

    fun read(context: Context): String? {
        return runCatching {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val encrypted = prefs.getString(TOKEN_KEY, null) ?: return null
            val iv = prefs.getString(IV_KEY, null) ?: return null
            val encryptedBytes = Base64.decode(encrypted, Base64.NO_WRAP)
            val ivBytes = Base64.decode(iv, Base64.NO_WRAP)

            val cipher = Cipher.getInstance(AES_TRANSFORMATION)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                cipher.init(
                    Cipher.DECRYPT_MODE,
                    getExistingAesKey(),
                    GCMParameterSpec(GCM_TAG_BITS, ivBytes)
                )
            } else {
                val wrappedKey = prefs.getString(WRAPPED_KEY_KEY, null) ?: return null
                val unwrappingCipher = Cipher.getInstance(RSA_TRANSFORMATION)
                unwrappingCipher.init(Cipher.DECRYPT_MODE, getOrCreateRsaPrivateKey())
                val rawAesKey = unwrappingCipher.doFinal(Base64.decode(wrappedKey, Base64.NO_WRAP))
                val aesKey = javax.crypto.spec.SecretKeySpec(rawAesKey, "AES")
                cipher.init(Cipher.DECRYPT_MODE, aesKey, GCMParameterSpec(GCM_TAG_BITS, ivBytes))
            }
            String(cipher.doFinal(encryptedBytes), Charsets.UTF_8)
        }.getOrNull()
    }

    fun readUsername(context: Context): String? {
        // Treat malformed or partially restored preferences as an unavailable session,
        // rather than allowing a SharedPreferences type mismatch to crash Activity startup.
        return runCatching {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(USERNAME_KEY, null)
                ?.takeIf { it.isNotBlank() }
        }.getOrNull()
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .remove(TOKEN_KEY)
            .remove(IV_KEY)
            .remove(USERNAME_KEY)
            .remove(WRAPPED_KEY_KEY)
            // Persist removal before deleting the Keystore key; otherwise an
            // asynchronous preference write can leave stale ciphertext behind.
            .commit()

        runCatching {
            KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }.let { keyStore ->
                keyStore.deleteEntry(AES_KEY_ALIAS)
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    keyStore.deleteEntry(RSA_KEY_ALIAS)
                }
            }
        }
    }

    private fun getExistingAesKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        return keyStore.getKey(AES_KEY_ALIAS, null) as? SecretKey
            ?: throw IllegalStateException("Secure session key is unavailable.")
    }

    private fun getOrCreateAesKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        (keyStore.getKey(AES_KEY_ALIAS, null) as? SecretKey)?.let { return it }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEY_STORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                AES_KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }

    @Suppress("DEPRECATION") // Required for the Android 5.x-5.1 Keystore RSA fallback.
    private fun getOrCreateRsaPublicKey(context: Context): java.security.PublicKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        (keyStore.getCertificate(RSA_KEY_ALIAS)?.publicKey)?.let { return it }

        val start = Calendar.getInstance()
        val end = Calendar.getInstance().apply { add(Calendar.YEAR, 25) }
        val generator = KeyPairGenerator.getInstance("RSA", ANDROID_KEY_STORE)
        generator.initialize(
            KeyPairGeneratorSpec.Builder(context)
                .setAlias(RSA_KEY_ALIAS)
                .setSubject(X500Principal("CN=2Chat native session"))
                .setSerialNumber(BigInteger.ONE)
                .setStartDate(start.time)
                .setEndDate(end.time)
                .setKeySize(2048)
                .build()
        )
        return generator.generateKeyPair().public
    }

    private fun getOrCreateRsaPrivateKey(): java.security.PrivateKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        return keyStore.getKey(RSA_KEY_ALIAS, null) as? java.security.PrivateKey
            ?: throw IllegalStateException("Secure session key is unavailable.")
    }
}
