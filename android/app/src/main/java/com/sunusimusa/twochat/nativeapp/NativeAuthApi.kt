package com.sunusimusa.twochat.nativeapp

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

internal data class NativeLoginResult(
    val token: String?,
    val username: String?,
    val message: String,
    val success: Boolean
)

internal object NativeAuthApi {
    private const val BASE_URL = "https://twochat-vg3s.onrender.com"

    fun login(identifier: String, password: String): NativeLoginResult {
        var connection: HttpURLConnection? = null

        return try {
            connection = (URL("$BASE_URL/api/auth/login").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 20_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }

            val payload = JSONObject()
                .put("username", identifier.trim())
                .put("password", password)
                .toString()

            connection.outputStream.use { output ->
                output.write(payload.toByteArray(Charsets.UTF_8))
            }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = stream?.use { input ->
                BufferedReader(InputStreamReader(input, Charsets.UTF_8)).use { it.readText() }
            }.orEmpty()

            val response = runCatching { JSONObject(responseText) }.getOrNull()
                ?: return NativeLoginResult(null, null, "The server returned an unreadable response.", false)

            val succeeded = status in 200..299 && response.optBoolean("success", false)
            if (!succeeded) {
                NativeLoginResult(
                    token = null,
                    username = null,
                    message = response.optString("message").ifBlank { "Unable to sign in. Please try again." },
                    success = false
                )
            } else {
                val user = response.optJSONObject("user")
                val token = response.optString("token").takeIf { it.isNotBlank() }
                NativeLoginResult(
                    token = token,
                    username = user?.optString("username"),
                    message = "Signed in successfully.",
                    success = token != null
                )
            }
        } catch (_: Exception) {
            NativeLoginResult(
                token = null,
                username = null,
                message = "Could not connect to 2Chat. Check your internet connection and try again.",
                success = false
            )
        } finally {
            connection?.disconnect()
        }
    }
}
