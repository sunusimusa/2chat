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

internal data class NativeProfileResult(val user: JSONObject?, val message: String, val success: Boolean)\n\ninternal object NativeAuthApi {
    private const val BASE_URL = "https://twochat-vg3s.onrender.com"


    fun getMyProfile(username: String, token: String): NativeProfileResult {
        var connection: HttpURLConnection? = null
        return try {
            val safeUsername = java.net.URLEncoder.encode(username, "UTF-8")
            connection = (URL("$BASE_URL/api/users/profile/$safeUsername").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15_000
                readTimeout = 25_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val response = runCatching { JSONObject(responseText) }.getOrNull()
                ?: return NativeProfileResult(null, "The server returned an unreadable profile.", false)
            val user = response.optJSONObject("user")
            if (status in 200..299 && response.optBoolean("success") && user != null) {
                NativeProfileResult(user, "Profile loaded.", true)
            } else {
                NativeProfileResult(null, response.optString("message").ifBlank { "Unable to load profile." }, false)
            }
        } catch (_: Exception) {
            NativeProfileResult(null, "Could not connect to 2Chat. Check your connection.", false)
        } finally {
            connection?.disconnect()
        }
    }
\n    fun login(identifier: String, password: String): NativeLoginResult {
        val payload = JSONObject()
            .put("username", identifier.trim())
            .put("password", password)
        return post("/api/auth/login", payload, "Unable to sign in. Please try again.")
    }

    fun register(
        username: String,
        firstName: String,
        lastName: String,
        email: String,
        phoneNumber: String,
        dateOfBirth: String,
        password: String,
        referralCode: String
    ): NativeLoginResult {
        val payload = JSONObject()
            .put("username", username.trim())
            .put("firstName", firstName.trim())
            .put("lastName", lastName.trim())
            .put("email", email.trim())
            .put("phoneNumber", phoneNumber.trim())
            .put("dateOfBirth", dateOfBirth.trim())
            .put("password", password)

        if (referralCode.isNotBlank()) {
            payload.put("referralCode", referralCode.trim())
        }

        return post("/api/auth/register", payload, "Unable to create your account. Please try again.")
    }

    private fun post(path: String, payload: JSONObject, fallbackMessage: String): NativeLoginResult {
        var connection: HttpURLConnection? = null

        return try {
            connection = (URL("$BASE_URL$path").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 25_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }

            connection.outputStream.use { output ->
                output.write(payload.toString().toByteArray(Charsets.UTF_8))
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
                    message = response.optString("message").ifBlank { fallbackMessage },
                    success = false
                )
            } else {
                val user = response.optJSONObject("user")
                val token = response.optString("token").takeIf { it.isNotBlank() }
                NativeLoginResult(
                    token = token,
                    username = user?.optString("username"),
                    message = response.optString("message").ifBlank { "Signed in successfully." },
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
