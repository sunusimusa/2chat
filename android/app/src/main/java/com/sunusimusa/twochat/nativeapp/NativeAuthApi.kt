package com.sunusimusa.twochat.nativeapp

import org.json.JSONObject
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.EmptyCoroutineContext
import kotlinx.coroutines.asContextElement

internal data class NativeLoginResult(
    val token: String?,
    val username: String?,
    val message: String,
    val success: Boolean,
    val requiresEmailVerification: Boolean = false,
    val email: String? = null
)

internal data class NativeProfileResult(
    val user: JSONObject?,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)


internal data class NativeChatListResult(
    val chats: List<JSONObject>,
    val unreadPeople: Int,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativeGroupListResult(
    val groups: List<JSONObject>,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativeMessagesResult(
    val messages: List<JSONObject>,
    val hasMore: Boolean,
    val nextCursor: String?,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)


internal data class NativeSendMessageResult(
    val message: JSONObject?,
    val error: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativeShortUploadResult(
    val video: JSONObject?,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativePostUploadFile(
    val bytes: ByteArray,
    val mimeType: String,
    val fileName: String
)

internal data class NativeStatusFeedResult(
    val statuses: List<JSONObject>,
    val message: String,
    val success: Boolean,
    val httpStatus: Int,
    val hasMore: Boolean? = null
)

internal data class NativePostFeedResult(
    val posts: List<JSONObject>,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativeShortFeedResult(
    val videos: List<JSONObject>,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)


internal data class NativeNotificationResult(
    val notifications: List<JSONObject>,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativeActionResult(
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativePageFollowersResult(
    val followers: List<JSONObject>,
    val total: Int,
    val page: Int,
    val limit: Int,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal data class NativePageListResult(
    val pages: List<JSONObject>,
    val pagesOwnedCount: Int,
    val maxPages: Int,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal object NativeAuthApi {

    // Each Activity owns a monotonically increasing request-session ID. A worker
    // captures that ID when it is submitted, so a late task from a destroyed
    // Activity can never join a newer Activity's session.
    private val connectionLock = Any()
    private val activeConnections = LinkedHashMap<HttpURLConnection, Long>()
    private val requestSessionThreadLocal = ThreadLocal<Long?>()
    private var nextRequestSessionId = 0L
    private var activeRequestSessionId: Long? = null

    fun beginRequestSession(): Long {
        val (sessionId, staleConnections) = synchronized(connectionLock) {
            val stale = activeConnections.keys.toList()
            activeConnections.clear()
            (++nextRequestSessionId).also { activeRequestSessionId = it } to stale
        }
        // A new authenticated identity must not leave requests from the previous
        // identity running. Disconnect outside the lock to avoid blocking registration.
        staleConnections.forEach { connection -> runCatching { connection.disconnect() } }
        return sessionId
    }

    fun <T> withRequestSession(sessionId: Long, block: () -> T): T {
        val previous = requestSessionThreadLocal.get()
        requestSessionThreadLocal.set(sessionId)
        return try {
            block()
        } finally {
            if (previous == null) requestSessionThreadLocal.remove()
            else requestSessionThreadLocal.set(previous)
        }
    }

    /**
     * Captures the active session when a coroutine is launched and carries it
     * across dispatcher changes. A stale coroutine cannot adopt a newer session.
     */
    fun requestSessionContext(): CoroutineContext {
        val sessionId = requestSessionThreadLocal.get()
            ?: synchronized(connectionLock) { activeRequestSessionId }
            ?: return EmptyCoroutineContext
        return requestSessionThreadLocal.asContextElement(sessionId)
    }

    fun cancelActiveRequests(sessionId: Long) {
        val connections = synchronized(connectionLock) {
            if (activeRequestSessionId != sessionId) return
            activeRequestSessionId = null
            val owned = activeConnections.filterValues { it == sessionId }.keys.toList()
            owned.forEach { activeConnections.remove(it) }
            owned
        }
        connections.forEach { connection -> runCatching { connection.disconnect() } }
    }

    private fun releaseConnection(connection: HttpURLConnection?) {
        if (connection == null) return
        synchronized(connectionLock) { activeConnections.remove(connection) }
        runCatching { connection.disconnect() }
    }

    private fun readResponseBody(stream: InputStream?): String =
        NativeResponseBodyReader.read(stream)

    // Keep every native request on HTTPS and refuse redirects so auth headers
    // cannot be carried to an unexpected host or downgraded to cleartext.
    private fun openConnection(url: String): HttpURLConnection {
        val baseUri = java.net.URI(NativeApiConfig.baseUrl)
        val requestUri = runCatching { java.net.URI(url) }.getOrNull()
            ?: throw IllegalArgumentException("Native API request URL is invalid.")
        require(
            requestUri.scheme.equals("https", ignoreCase = true) &&
                requestUri.host.equals(baseUri.host, ignoreCase = true) &&
                requestUri.port == baseUri.port &&
                requestUri.userInfo == null &&
                requestUri.fragment == null
        ) {
            "Native API requests must use the configured HTTPS host."
        }
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = false
            connectTimeout = 15000
            readTimeout = 30000
        }
        val sessionId = requestSessionThreadLocal.get()
        val registered = synchronized(connectionLock) {
            if (sessionId == null || activeRequestSessionId != sessionId) {
                false
            } else {
                activeConnections[connection] = sessionId
                true
            }
        }
        if (!registered) {
            runCatching { connection.disconnect() }
            throw IllegalStateException("Native request session is no longer active.")
        }
        return connection
    }

    private fun parseServerTimestamp(rawValue: String): Long? {
        if (rawValue.isBlank() || rawValue == "null") return null
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX"
        )
        return patterns.firstNotNullOfOrNull { pattern ->
            runCatching {
                java.text.SimpleDateFormat(pattern, java.util.Locale.US).apply {
                    timeZone = java.util.TimeZone.getTimeZone("UTC")
                    isLenient = false
                }.parse(rawValue)?.time
            }.getOrNull()
        }
    }


    fun getNotifications(username: String, token: String): NativeNotificationResult {
        var connection: HttpURLConnection? = null
        return try {
            val safeUsername = URLEncoder.encode(username, "UTF-8")
            connection = openConnection("${NativeApiConfig.baseUrl}/api/notifications/$safeUsername").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val array = response?.optJSONArray("notifications")
            val success = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeNotificationResult(
                if (success) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                if (success) "Notifications loaded." else response?.optString("message").orEmpty().ifBlank { "Unable to load notifications." },
                success,
                status
            )
        } catch (_: Exception) {
            NativeNotificationResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun markNotificationRead(notificationId: String, token: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            val payload = JSONObject().put("id", notificationId)
            connection = openConnection("${NativeApiConfig.baseUrl}/api/notifications/read").apply {
                requestMethod = "PUT"
                connectTimeout = 15000
                readTimeout = 25000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank { if (success) "Notification marked as read." else "Unable to update notification." },
                success,
                status
            )
        } catch (_: Exception) {
            NativeActionResult("Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun getMyGroups(token: String): NativeGroupListResult {
        var connection: HttpURLConnection? = null
        return try {
            connection = openConnection("${NativeApiConfig.baseUrl}/api/groups/mine").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val array = response?.optJSONArray("groups")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                val groups = (0 until array.length()).mapNotNull { array.optJSONObject(it) }
                NativeGroupListResult(groups, "Groups loaded.", true, status)
            } else {
                NativeGroupListResult(
                    emptyList(),
                    response?.optString("message").orEmpty().ifBlank { "Unable to load your groups." },
                    false,
                    status
                )
            }
        } catch (_: Exception) {
            NativeGroupListResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun getGroupMessages(groupId: String, token: String, before: String? = null): NativeMessagesResult {
        var connection: HttpURLConnection? = null
        return try {
            val safeGroupId = URLEncoder.encode(groupId, "UTF-8")
            val query = buildString {
                append("?limit=50")
                if (!before.isNullOrBlank()) append("&before=").append(URLEncoder.encode(before, "UTF-8"))
            }
            connection = openConnection("${NativeApiConfig.baseUrl}/api/group-messages/$safeGroupId$query").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 30000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val array = response?.optJSONArray("messages")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                NativeMessagesResult(
                    (0 until array.length()).mapNotNull { array.optJSONObject(it) },
                    response.optBoolean("hasMore"),
                    response.optString("nextCursor").takeIf { it.isNotBlank() && it != "null" },
                    "Group messages loaded.", true, status
                )
            } else {
                NativeMessagesResult(emptyList(), false, null,
                    response?.optString("message").orEmpty().ifBlank { "Unable to load group messages." }, false, status)
            }
        } catch (_: Exception) {
            NativeMessagesResult(emptyList(), false, null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun sendGroupTextMessage(groupId: String, text: String, token: String): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            val boundary = "2ChatGroupBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/group-messages/send").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 30000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.bufferedWriter(Charsets.UTF_8).use { writer ->
                fun field(name: String, value: String) {
                    writer.append("--").append(boundary).append("\r\n")
                    writer.append("Content-Disposition: form-data; name=\"").append(name).append("\"\r\n\r\n")
                    writer.append(value).append("\r\n")
                }
                field("groupId", groupId)
                field("text", text)
                writer.append("--").append(boundary).append("--\r\n")
                writer.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(message,
                if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to send group message." },
                success, status)
        } catch (_: Exception) {
            NativeSendMessageResult(null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun sendGroupMediaMessage(
        groupId: String,
        mediaField: String,
        mediaBytes: ByteArray,
        mimeType: String,
        fileName: String,
        token: String,
        voiceDurationSeconds: Int = 0
    ): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            require(mediaField == "image" || mediaField == "voice") { "Unsupported group media type." }
            require(mediaBytes.isNotEmpty()) { "Selected media is empty." }
            require(mediaBytes.size <= 10 * 1024 * 1024) { "Media must be 10 MB or smaller." }
            if (mediaField == "image") {
                require(mimeType in setOf("image/jpeg", "image/png", "image/webp", "image/gif")) {
                    "Choose a JPEG, PNG, WebP or GIF image."
                }
            } else {
                require(mimeType == "audio/mp4") { "Voice recording format is not supported." }
                require(voiceDurationSeconds in 1..120) { "Voice message must be 2 minutes or shorter." }
            }

            val boundary = "2ChatGroupMediaBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/group-messages/send").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                fun field(name: String, value: String) {
                    output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray(Charsets.UTF_8))
                }
                field("groupId", groupId)
                field("text", "")
                if (mediaField == "voice") field("voiceDuration", voiceDurationSeconds.toString())
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"$mediaField\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: $mimeType\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(mediaBytes)
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(
                message,
                if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to send group media." },
                success,
                status
            )
        } catch (error: Exception) {
            NativeSendMessageResult(null, error.message ?: "Could not upload group media. Check your connection and try again.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }


    private fun shortJsonRequest(
        path: String,
        method: String,
        token: String,
        payload: JSONObject? = null
    ): Pair<JSONObject?, Int> {
        var connection: HttpURLConnection? = null
        return try {
            connection = openConnection("${NativeApiConfig.baseUrl}$path").apply {
                requestMethod = method
                connectTimeout = 15000
                readTimeout = 30000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                if (payload != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(payload.toString()) }
                }
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            response to status
        } finally {
            releaseConnection(connection)
        }
    }

    fun getShorts(token: String): NativeShortFeedResult {
        return try {
            val (response, status) = shortJsonRequest("/api/shorts/foryou", "GET", token)
            val array = response?.optJSONArray("videos")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                NativeShortFeedResult(
                    (0 until array.length()).mapNotNull { array.optJSONObject(it) },
                    "Shorts loaded.", true, status
                )
            } else {
                NativeShortFeedResult(
                    emptyList(),
                    response?.optString("message").orEmpty().ifBlank { "Unable to load Shorts." },
                    false, status
                )
            }
        } catch (error: Exception) {
            NativeShortFeedResult(emptyList(), error.message ?: "Could not load Shorts.", false, -1)
        }
    }


    fun uploadShortVideo(
        input: InputStream,
        mimeType: String,
        fileName: String,
        caption: String,
        hashtags: String,
        token: String
    ): NativeShortUploadResult {
        var connection: HttpURLConnection? = null
        return try {
            require(mimeType.startsWith("video/")) { "Choose a video file." }
            val boundary = "2ChatShortUploadBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/shorts/upload").apply {
                requestMethod = "POST"
                connectTimeout = 20000
                readTimeout = 600000
                doOutput = true
                setChunkedStreamingMode(64 * 1024)
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                fun field(name: String, value: String) {
                    output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray(Charsets.UTF_8))
                }
                field("caption", caption.take(500))
                field("category", "general")
                field("hashtags", hashtags.take(600))
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"video\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: $mimeType\r\n\r\n".toByteArray(Charsets.UTF_8))
                val buffer = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    require(total <= 100L * 1024 * 1024) { "Video must be 100 MB or smaller." }
                    output.write(buffer, 0, count)
                }
                require(total > 0) { "The selected video is empty." }
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val video = response?.optJSONObject("video")
            val success = status in 200..299 && response?.optBoolean("success") == true && video != null
            NativeShortUploadResult(
                video,
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Short uploaded." else "Unable to upload this Short."
                },
                success,
                status
            )
        } catch (error: Exception) {
            NativeShortUploadResult(null, error.message ?: "Could not upload this Short.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun getSavedShortIds(token: String): Set<String> {
        return try {
            val (response, status) = shortJsonRequest("/api/shorts/saved", "GET", token)
            val array = response?.optJSONArray("videos")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                (0 until array.length()).mapNotNull { array.optJSONObject(it)?.optString("_id") }
                    .filter { it.isNotBlank() && it != "null" }.toSet()
            } else emptySet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun likeShort(videoId: String, token: String): NativeActionResult =
        shortAction("/api/shorts/like", "PUT", token, JSONObject().put("videoId", videoId))

    fun commentShort(videoId: String, text: String, token: String): NativeActionResult =
        shortAction("/api/shorts/comment", "PUT", token, JSONObject().put("videoId", videoId).put("text", text))

    fun saveShort(videoId: String, token: String): NativeActionResult =
        shortAction("/api/shorts/save", "PUT", token, JSONObject().put("videoId", videoId))

    fun viewShort(videoId: String, token: String): NativeActionResult =
        shortAction("/api/shorts/view/${URLEncoder.encode(videoId, "UTF-8")}", "PUT", token)

    fun shareShort(videoId: String, token: String): NativeActionResult =
        shortAction("/api/shorts/share/${URLEncoder.encode(videoId, "UTF-8")}", "PUT", token)

    fun followShortCreator(username: String, token: String): NativeActionResult =
        shortAction("/api/users/follow", "PUT", token, JSONObject().put("targetUsername", username))

    private fun shortAction(
        path: String,
        method: String,
        token: String,
        payload: JSONObject? = null
    ): NativeActionResult {
        return try {
            val (response, status) = shortJsonRequest(path, method, token, payload)
            val success = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Done." else "Unable to complete this action."
                },
                success,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Could not connect to 2Chat.", false, -1)
        }
    }




    fun getFriendRequests(username: String, token: String): NativeStatusFeedResult {
        val safe = URLEncoder.encode(username, "UTF-8")
        return try {
            val (response, status) = shortJsonRequest("/api/friends/requests/$safe", "GET", token)
            val array = response?.optJSONArray("requests")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "Requests loaded." else "Unable to load requests." }, ok, status)
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load requests.", false, -1) }
    }

    fun getFriends(username: String, token: String): NativeStatusFeedResult {
        val safe = URLEncoder.encode(username, "UTF-8")
        return try {
            val (response, status) = shortJsonRequest("/api/friends/list/$safe", "GET", token)
            val array = response?.optJSONArray("friends")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(if (ok) (0 until array!!.length()).mapNotNull { value ->
                val item = array.opt(value)
                when (item) {
                    is JSONObject -> item
                    is String -> JSONObject().put("username", item)
                    else -> null
                }
            } else emptyList(), response?.optString("message").orEmpty().ifBlank { if (ok) "Friends loaded." else "Unable to load friends." }, ok, status)
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load friends.", false, -1) }
    }

    fun discoverPeople(token: String, page: Int = 1): NativeStatusFeedResult {
        return try {
            val (response, status) = shortJsonRequest("/api/users/all?page=${page.coerceAtLeast(1)}&limit=20", "GET", token)
            val array = response?.optJSONArray("users")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "People loaded." else "Unable to discover people." },
                ok, status, response?.optJSONObject("pagination")?.optBoolean("hasNextPage")
            )
        } catch (error: Exception) {
            NativeStatusFeedResult(emptyList(), error.message ?: "Unable to discover people.", false, -1)
        }
    }

    fun discoverPeoplePage(page: Int, token: String): NativeStatusFeedResult {
        val safePage = page.coerceAtLeast(1)
        return try {
            val (response, status) = shortJsonRequest("/api/users/all?page=$safePage&limit=20", "GET", token)
            val array = response?.optJSONArray("users")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { "Unable to load people." }, ok, status)
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load people.", false, -1) }
    }

    fun searchPeople(keyword: String, token: String, page: Int = 1): NativeStatusFeedResult {
        val safe = URLEncoder.encode(keyword.trim(), "UTF-8")
        return try {
            val (response, status) = shortJsonRequest("/api/users/search/$safe?page=${page.coerceAtLeast(1)}&limit=20", "GET", token)
            val array = response?.optJSONArray("users")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "People found." else "Unable to search people." }, ok, status, response?.optJSONObject("pagination")?.optBoolean("hasNextPage")
            )
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to search people.", false, -1) }
    }

    fun searchShorts(keyword: String, token: String, page: Int = 1): NativeStatusFeedResult {
        val safe = URLEncoder.encode(keyword.trim(), "UTF-8")
        return try {
            val (response, status) = shortJsonRequest("/api/shorts/search/$safe?page=${page.coerceAtLeast(1)}&limit=20", "GET", token)
            val array = response?.optJSONArray("videos")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "Shorts found." else "Unable to search Shorts." },
                ok, status, response?.optJSONObject("pagination")?.optBoolean("hasMore")
            )
        } catch (error: Exception) {
            NativeStatusFeedResult(emptyList(), error.message ?: "Unable to search Shorts.", false, -1)
        }
    }

    fun discoverPagesPage(page: Int, keyword: String, token: String): NativeStatusFeedResult {
        val query = buildString {
            append("?page=").append(page.coerceAtLeast(1)).append("&limit=20")
            if (keyword.isNotBlank()) append("&q=").append(URLEncoder.encode(keyword.trim().take(80), "UTF-8"))
        }
        return try {
            val (response, status) = shortJsonRequest("/api/pages/discover$query", "GET", token)
            val array = response?.optJSONArray("pages")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { "Unable to load Pages." }, ok, status)
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load Pages.", false, -1) }
    }

    fun discoverPages(keyword: String, token: String, page: Int = 1): NativeStatusFeedResult {
        return try {
            val query = buildString {
                append("?page=").append(page.coerceAtLeast(1)).append("&limit=20")
                if (keyword.isNotBlank()) append("&q=").append(URLEncoder.encode(keyword.trim().take(80), "UTF-8"))
            }
            val (response, status) = shortJsonRequest("/api/pages/discover$query", "GET", token)
            val array = response?.optJSONArray("pages")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "Pages loaded." else "Unable to discover Pages." },
                ok, status, response?.optJSONObject("pagination")?.let { it.optInt("page") < it.optInt("pages") }
            )
        } catch (error: Exception) {
            NativeStatusFeedResult(emptyList(), error.message ?: "Unable to discover Pages.", false, -1)
        }
    }

    fun searchShortsPage(page: Int, keyword: String, token: String): NativeStatusFeedResult {
        val safe = URLEncoder.encode(keyword.trim(), "UTF-8")
        return try {
            val (response, status) = shortJsonRequest("/api/shorts/search/$safe?page=${page.coerceAtLeast(1)}&limit=20", "GET", token)
            val array = response?.optJSONArray("videos")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { "Unable to load Shorts." }, ok, status)
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load Shorts.", false, -1) }
    }

    fun getPageByUsername(username: String, token: String): NativeActionResult {
        return try {
            val safe = URLEncoder.encode(username.trim().take(30), "UTF-8")
            val (response, status) = shortJsonRequest("/api/pages/username/$safe", "GET", token)
            val page = response?.optJSONObject("page")
            val ok = status in 200..299 && response?.optBoolean("success") == true && page != null
            NativeActionResult(
                if (ok) page!!.toString() else response?.optString("message").orEmpty().ifBlank { "Unable to load Page." },
                ok, status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Unable to load Page.", false, -1)
        }
    }


    fun getPageInsights(pageId: String, token: String): NativeActionResult {
        return try {
            val safeId = URLEncoder.encode(pageId, "UTF-8")
            val (response, status) = shortJsonRequest("/api/page-social/$safeId/insights", "GET", token)
            val metrics = response?.optJSONObject("metrics")
            val ok = status in 200..299 && response?.optBoolean("success") == true && metrics != null
            NativeActionResult(
                if (ok) metrics!!.toString() else response?.optString("message").orEmpty().ifBlank { "Unable to load Page insights." },
                ok,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Unable to load Page insights.", false, -1)
        }
    }

    fun getMyPages(token: String): NativePageListResult {
        return try {
            val (response, status) = shortJsonRequest("/api/pages/mine", "GET", token)
            val array = response?.optJSONArray("pages")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativePageListResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optInt("pagesOwnedCount") ?: 0,
                response?.optInt("maxPages") ?: 5,
                response?.optString("message").orEmpty().ifBlank { if (ok) "Your Pages loaded." else "Unable to load your Pages." },
                ok,
                status
            )
        } catch (error: Exception) {
            NativePageListResult(emptyList(), 0, 5, error.message ?: "Unable to load your Pages.", false, -1)
        }
    }

    /**
     * Submit a free Page verification application for admin review.
     * Paid verification remains a separate Paystack flow and still requires evidence.
     */
    fun applyForPageVerification(
        pageId: String,
        reason: String,
        publicLinks: List<String>,
        token: String
    ): NativeActionResult {
        val cleanReason = reason.trim()
        val links = publicLinks.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (pageId.isBlank()) return NativeActionResult("Page ID is missing.", false, -1)
        if (cleanReason.length < 20) return NativeActionResult("Explain why this Page should be verified (at least 20 characters).", false, -1)
        if (links.size > 5 || links.any { !NativeVerificationInputPolicy.isPublicHttpUrl(it) }) {
            return NativeActionResult("Use up to 5 valid HTTP or HTTPS evidence links.", false, -1)
        }
        return pageAction(
            "/api/pages/${URLEncoder.encode(pageId, "UTF-8")}/verification/apply",
            "POST",
            token,
            JSONObject().put("reason", cleanReason).put("publicLinks", org.json.JSONArray(links))
        )
    }

    /** Initialize the Page's ₦5,000 / 30-day Paystack verification payment. */
    fun initializePageVerificationPayment(
        pageId: String,
        reason: String,
        publicLinks: List<String>,
        token: String
    ): NativePaymentInitResult {
        val cleanReason = reason.trim()
        val links = publicLinks.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (pageId.isBlank()) return NativePaymentInitResult(null, "Page ID is missing.", false, -1)
        if (cleanReason.length < 20 || links.isEmpty() || links.size > 5 ||
            links.any { !NativeVerificationInputPolicy.isPublicHttpUrl(it) }) {
            return NativePaymentInitResult(null, "Provide a reason of at least 20 characters and 1–5 valid public HTTP/HTTPS evidence links.", false, -1)
        }
        return try {
            val (response, status) = shortJsonRequest(
                "/api/pages/${URLEncoder.encode(pageId, "UTF-8")}/verification/payments/initialize",
                "POST", token,
                JSONObject().put("reason", cleanReason).put("publicLinks", org.json.JSONArray(links))
            )
            val payment = response?.optJSONObject("payment")
            val authorizationUrl = payment?.optString("authorizationUrl").orEmpty()
            val valid = status in 200..299 && response?.optBoolean("success") == true &&
                payment?.optInt("amount") == 5000 &&
                payment.optString("currency").equals("NGN", true) &&
                NativeVerificationInputPolicy.isTrustedPaystackCheckout(authorizationUrl)
            NativePaymentInitResult(
                if (valid) payment else null,
                if (valid) "Paystack checkout initialized." else response?.optString("message").orEmpty().ifBlank { "Payment initialization returned invalid checkout details." },
                valid, status
            )
        } catch (error: Exception) {
            NativePaymentInitResult(null, error.message ?: "Could not initialize Page verification payment.", false, -1)
        }
    }

    fun verifyPageVerificationPayment(reference: String, token: String): NativeActionResult =
        verifyVerificationPayment("/api/pages/verification/payments/verify", reference, token)

    fun verifyVerifiedBadgePayment(reference: String, token: String): NativeActionResult =
        verifyVerificationPayment("/api/verified-badge/payments/verify", reference, token)

    private fun verifyVerificationPayment(path: String, reference: String, token: String): NativeActionResult {
        val cleanReference = reference.trim()
        if (cleanReference.isBlank() || cleanReference.length > 160) {
            return NativeActionResult("Payment reference is invalid.", false, -1)
        }
        return try {
            val (response, status) = shortJsonRequest(path, "POST", token, JSONObject().put("reference", cleanReference))
            val ok = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(response?.optString("message").orEmpty().ifBlank {
                if (ok) "Payment verified." else "Unable to verify payment."
            }, ok, status)
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Unable to verify payment.", false, -1)
        }
    }

    fun getVerifiedBadgeStatus(token: String): NativeActionResult =
        try {
            val (response, status) = shortJsonRequest("/api/verified-badge/status", "GET", token)
            val ok = status in 200..299 && response?.optBoolean("success") == true && response.optJSONObject("verifiedBadge") != null
            NativeActionResult(if (ok) response!!.toString() else response?.optString("message").orEmpty().ifBlank { "Unable to load Verified Badge status." }, ok, status)
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Unable to load Verified Badge status.", false, -1)
        }

    fun applyForVerifiedBadge(
        fullName: String,
        reason: String,
        publicLinks: List<String>,
        token: String
    ): NativeActionResult {
        val cleanName = fullName.trim()
        val cleanReason = reason.trim()
        val links = publicLinks.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (cleanName.length < 3 || cleanReason.length < 20 || links.size > 5 ||
            links.any { !NativeVerificationInputPolicy.isPublicHttpUrl(it) }) {
            return NativeActionResult("Enter your full name, a reason of at least 20 characters, and up to 5 valid HTTP/HTTPS links.", false, -1)
        }
        return try {
            val (response, status) = shortJsonRequest(
                "/api/verified-badge/apply", "POST", token,
                JSONObject().put("fullName", cleanName).put("reason", cleanReason).put("publicLinks", org.json.JSONArray(links))
            )
            val ok = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(response?.optString("message").orEmpty().ifBlank { if (ok) "Verified Badge application submitted." else "Unable to submit Verified Badge application." }, ok, status)
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Unable to submit Verified Badge application.", false, -1)
        }
    }

    /** Payment is available only after the personal identity application is approved. */
    fun initializeVerifiedBadgePayment(token: String): NativePaymentInitResult =
        try {
            val (response, status) = shortJsonRequest("/api/verified-badge/payments/initialize", "POST", token, JSONObject())
            val payment = response?.optJSONObject("payment")
            val url = payment?.optString("authorizationUrl").orEmpty()
            val valid = status in 200..299 && response?.optBoolean("success") == true &&
                payment?.optInt("amount") == 2500 &&
                payment.optString("currency").equals("NGN", true) &&
                NativeVerificationInputPolicy.isTrustedPaystackCheckout(url)
            NativePaymentInitResult(
                if (valid) payment else null,
                if (valid) "Paystack checkout initialized." else response?.optString("message").orEmpty().ifBlank { "Payment initialization returned invalid checkout details." },
                valid, status
            )
        } catch (error: Exception) {
            NativePaymentInitResult(null, error.message ?: "Could not initialize Verified Badge payment.", false, -1)
        }

    fun getPageBlocks(pageId: String, token: String): NativeStatusFeedResult {
        return try {
            val safeId = URLEncoder.encode(pageId, "UTF-8")
            val (response, status) = shortJsonRequest("/api/pages/$safeId/blocks", "GET", token)
            val array = response?.optJSONArray("blockedUsers")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "Blocked users loaded." else "Unable to load blocked users." },
                ok, status, false
            )
        } catch (error: Exception) {
            NativeStatusFeedResult(emptyList(), error.message ?: "Unable to load blocked users.", false, -1, false)
        }
    }

    fun blockUserOnPage(pageId: String, userId: String, token: String): NativeActionResult =
        pageAction("/api/pages/${URLEncoder.encode(pageId, "UTF-8")}/block/${URLEncoder.encode(userId, "UTF-8")}", "POST", token, JSONObject())

    fun unblockUserOnPage(pageId: String, userId: String, token: String): NativeActionResult =
        pageAction("/api/pages/${URLEncoder.encode(pageId, "UTF-8")}/block/${URLEncoder.encode(userId, "UTF-8")}", "DELETE", token)

    fun getPageFollowers(pageId: String, page: Int, token: String): NativePageFollowersResult {
        return try {
            val safeId = URLEncoder.encode(pageId, "UTF-8")
            val (response, status) = shortJsonRequest("/api/pages/$safeId/followers?page=${page.coerceAtLeast(1)}&limit=25", "GET", token)
            val array = response?.optJSONArray("followers")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativePageFollowersResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optInt("total") ?: 0,
                response?.optInt("page") ?: page,
                response?.optInt("limit") ?: 25,
                response?.optString("message").orEmpty().ifBlank { if (ok) "Page followers loaded." else "Unable to load Page followers." },
                ok, status
            )
        } catch (error: Exception) {
            NativePageFollowersResult(emptyList(), 0, page, 25, error.message ?: "Unable to load Page followers.", false, -1)
        }
    }

    private fun pageAction(path: String, method: String, token: String, payload: JSONObject? = null): NativeActionResult {
        return try {
            val (response, status) = shortJsonRequest(path, method, token, payload)
            val ok = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank { if (ok) "Page updated." else "Unable to complete Page action." },
                ok,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Could not connect to 2Chat.", false, -1)
        }
    }

    fun createPage(name: String, username: String, category: String, description: String, token: String): NativeActionResult {
        val payload = JSONObject()
            .put("name", name.trim())
            .put("username", username.trim())
            .put("category", category.trim())
            .put("description", description.trim())
        return pageAction("/api/pages", "POST", token, payload)
    }

    fun updatePage(pageId: String, payload: JSONObject, token: String): NativeActionResult =
        pageAction("/api/pages/${URLEncoder.encode(pageId, "UTF-8")}", "PATCH", token, payload)

    fun deletePage(pageId: String, token: String): NativeActionResult =
        pageAction("/api/pages/${URLEncoder.encode(pageId, "UTF-8")}", "DELETE", token)

    fun uploadPageImage(pageId: String, field: String, imageBytes: ByteArray, mimeType: String, fileName: String, token: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            require(field == "avatar" || field == "cover") { "Choose a valid Page image type." }
            require(imageBytes.isNotEmpty()) { "The selected image is empty." }
            require(imageBytes.size <= 5 * 1024 * 1024) { "Page images must be 5 MB or smaller." }
            require(mimeType in setOf("image/jpeg", "image/png", "image/webp")) { "Choose a JPEG, PNG or WebP image." }
            val boundary = "2ChatPageImageBoundary7MA4YWxkTrZu0gW"
            val safeId = URLEncoder.encode(pageId, "UTF-8")
            connection = openConnection("${NativeApiConfig.baseUrl}/api/pages/$safeId/media/$field").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"image\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: $mimeType\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(imageBytes)
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val ok = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank { if (ok) "Page image updated." else "Unable to upload Page image." },
                ok,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Could not upload Page image.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun followPage(pageId: String, token: String): NativeActionResult =
        friendAction("/api/pages/$pageId/follow", "POST", token, JSONObject())

    fun unfollowPage(pageId: String, token: String): NativeActionResult =
        friendAction("/api/pages/$pageId/follow", "DELETE", token, JSONObject())

    fun getBlockedPeople(token: String): NativeStatusFeedResult {
        return try {
            val (response, status) = shortJsonRequest("/api/users/blocked", "GET", token)
            val array = response?.optJSONArray("users")
            val ok = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (ok) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (ok) "Blocked users loaded." else "Unable to load blocked users." }, ok, status
            )
        } catch (e: Exception) { NativeStatusFeedResult(emptyList(), e.message ?: "Unable to load blocked users.", false, -1) }
    }

    fun unblockPerson(userId: String, token: String): NativeActionResult =
        friendAction("/api/users/block/$userId", "DELETE", token, JSONObject())

    fun toggleFollow(targetUsername: String, token: String): NativeActionResult =
        friendAction("/api/users/follow", "PUT", token, JSONObject().put("targetUsername", targetUsername))

    fun sendFriendRequest(receiver: String, token: String): NativeActionResult =
        friendAction("/api/friends/send", "POST", token, JSONObject().put("receiver", receiver))

    fun acceptFriendRequest(requestId: String, token: String): NativeActionResult =
        friendAction("/api/friends/accept", "POST", token, JSONObject().put("requestId", requestId))

    fun rejectFriendRequest(requestId: String, token: String): NativeActionResult =
        friendAction("/api/friends/reject", "POST", token, JSONObject().put("requestId", requestId))

    private fun friendAction(path: String, method: String, token: String, payload: JSONObject): NativeActionResult {
        return try {
            val (response, status) = shortJsonRequest(path, method, token, payload)
            val ok = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(response?.optString("message").orEmpty().ifBlank { if (ok) "Done." else "Unable to complete friend action." }, ok, status)
        } catch (e: Exception) { NativeActionResult(e.message ?: "Could not connect to 2Chat.", false, -1) }
    }

    fun getStatuses(token: String): NativeStatusFeedResult {
        return try {
            val (response, status) = shortJsonRequest("/api/status/all", "GET", token)
            val array = response?.optJSONArray("statuses")
            val success = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativeStatusFeedResult(
                if (success) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                if (success) "Statuses loaded." else response?.optString("message").orEmpty().ifBlank { "Unable to load statuses." },
                success,
                status
            )
        } catch (error: Exception) {
            NativeStatusFeedResult(emptyList(), error.message ?: "Could not load statuses.", false, -1)
        }
    }

    fun createStatus(media: String, mediaType: String, text: String, background: String, token: String): NativeActionResult {
        val payload = JSONObject()
            .put("media", media)
            .put("mediaType", mediaType)
            .put("text", text.trim())
            .put("background", background)
        return statusAction("/api/status/create", "POST", token, payload)
    }

    fun markStatusViewed(statusId: String, token: String): NativeActionResult =
        statusAction("/api/status/view/${URLEncoder.encode(statusId, "UTF-8")}", "PUT", token)

    private fun statusAction(path: String, method: String, token: String, payload: JSONObject? = null): NativeActionResult {
        return try {
            val (response, status) = shortJsonRequest(path, method, token, payload)
            val success = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank { if (success) "Done." else "Unable to complete status action." },
                success,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Could not connect to 2Chat.", false, -1)
        }
    }

    fun getPosts(token: String): NativePostFeedResult {
        return try {
            val (response, status) = shortJsonRequest("/api/posts/", "GET", token)
            val array = response?.optJSONArray("posts")
            val success = status in 200..299 && response?.optBoolean("success") == true && array != null
            NativePostFeedResult(
                if (success) (0 until array!!.length()).mapNotNull { array.optJSONObject(it) } else emptyList(),
                if (success) "Posts loaded." else response?.optString("message").orEmpty().ifBlank { "Unable to load posts." },
                success,
                status
            )
        } catch (_: Exception) {
            NativePostFeedResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
        }
    }

    fun createTextPost(text: String, token: String): NativePostFeedResult {
        return try {
            val (response, status) = shortJsonRequest(
                "/api/posts/create", "POST", token, JSONObject().put("text", text.trim())
            )
            val post = response?.optJSONObject("post")
            val success = status in 200..299 && response?.optBoolean("success") == true && post != null
            NativePostFeedResult(
                if (success) listOf(post!!) else emptyList(),
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Post published." else "Unable to publish post."
                },
                success,
                status
            )
        } catch (_: Exception) {
            NativePostFeedResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
        }
    }

    fun createPost(text: String, files: List<NativePostUploadFile>, token: String): NativePostFeedResult {
        var connection: HttpURLConnection? = null
        return try {
            NativePostUploadPolicy.validate(files)?.let { throw IllegalArgumentException(it) }
            val boundary = "2ChatPostUploadBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/posts/create").apply {
                requestMethod = "POST"
                connectTimeout = 20000
                readTimeout = 180000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"text\"\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(text.trim().toByteArray(Charsets.UTF_8))
                output.write("\r\n".toByteArray(Charsets.UTF_8))
                files.forEach { file ->
                    output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Disposition: form-data; name=\"file\"; filename=\"${NativeMultipartFileName.sanitize(file.fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Type: ${file.mimeType}\r\n\r\n".toByteArray(Charsets.UTF_8))
                    output.write(file.bytes)
                    output.write("\r\n".toByteArray(Charsets.UTF_8))
                }
                output.write("--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val post = response?.optJSONObject("post")
            val success = status in 200..299 && response?.optBoolean("success") == true && post != null
            NativePostFeedResult(
                if (success) listOf(post!!) else emptyList(),
                response?.optString("message").orEmpty().ifBlank { if (success) "Post published." else "Unable to publish post." },
                success,
                status
            )
        } catch (error: Exception) {
            NativePostFeedResult(emptyList(), error.message ?: "Could not publish this post.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun likePost(postId: String, token: String): NativeActionResult =
        postAction("/api/posts/like", token, JSONObject().put("postId", postId))

    fun commentPost(postId: String, text: String, token: String): NativeActionResult =
        postAction("/api/posts/comment", token, JSONObject().put("postId", postId).put("text", text))

    private fun postAction(path: String, token: String, payload: JSONObject): NativeActionResult {
        val (response, status) = shortJsonRequest(path, "PUT", token, payload)
        val success = status in 200..299 && response?.optBoolean("success") == true
        return NativeActionResult(
            response?.optString("message").orEmpty().ifBlank { if (success) "Done." else "Unable to complete this action." },
            success,
            status
        )
    }

    fun registerFcmToken(token: String, fcmToken: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            val payload = JSONObject().put("token", fcmToken)
            connection = openConnection("${NativeApiConfig.baseUrl}/api/auth/fcm-token").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 20000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success", false) == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Push token registered." else "Unable to register push token."
                },
                success,
                status
            )
        } catch (_: Exception) {
            NativeActionResult("Could not register push token while offline.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }


    fun unregisterFcmToken(token: String, fcmToken: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            val payload = JSONObject().put("token", fcmToken)
            connection = openConnection("${NativeApiConfig.baseUrl}/api/auth/fcm-token").apply {
                requestMethod = "DELETE"
                connectTimeout = 15000
                readTimeout = 20000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success", false) == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Push token removed." else "Unable to remove push token."
                },
                success,
                status
            )
        } catch (_: Exception) {
            NativeActionResult("Could not remove push token while offline.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun updateMyProfile(username: String, bio: String, token: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            val payload = JSONObject()
                .put("username", username.trim())
                .put("bio", bio.trim())
            connection = openConnection("${NativeApiConfig.baseUrl}/api/auth/profile").apply {
                requestMethod = "PUT"
                connectTimeout = 15000
                readTimeout = 25000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success", false) == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Profile updated." else "Unable to update profile."
                },
                success,
                status
            )
        } catch (_: Exception) {
            NativeActionResult("Could not update your profile. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun uploadProfileImage(isCover: Boolean, imageBytes: ByteArray, mimeType: String, fileName: String, token: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            require(imageBytes.isNotEmpty()) { "The selected image is empty." }
            require(imageBytes.size <= 5 * 1024 * 1024) { "Profile images must be 5 MB or smaller." }
            require(mimeType in setOf("image/jpeg", "image/png", "image/webp")) {
                "Choose a genuine JPEG, PNG or WebP image."
            }
            val boundary = "2ChatProfileBoundary7MA4YWxkTrZu0gW"
            val fieldName = if (isCover) "cover" else "avatar"
            val endpoint = if (isCover) "cover" else "avatar"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/auth/$endpoint").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"$fieldName\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: $mimeType\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(imageBytes)
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success", false) == true &&
                !response.optString(if (isCover) "cover" else "avatar").isNullOrBlank()
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Profile image updated." else response?.optString("message").orEmpty().ifBlank { "Unable to upload profile image." }
                },
                success,
                status
            )
        } catch (error: Exception) {
            NativeActionResult(error.message ?: "Could not upload profile image.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun getMyProfile(username: String, token: String): NativeProfileResult {
        var connection: HttpURLConnection? = null
        return try {
            val safeUsername = URLEncoder.encode(username, "UTF-8")
            connection = openConnection("${NativeApiConfig.baseUrl}/api/users/profile/$safeUsername").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = readResponseBody(stream)
            val response = runCatching { JSONObject(responseText) }.getOrNull()
            val user = response?.optJSONObject("user")
            if (status in 200..299 && response?.optBoolean("success") == true && user != null) {
                NativeProfileResult(user, "Profile loaded.", true, status)
            } else {
                NativeProfileResult(null, response?.optString("message").orEmpty().ifBlank { "Unable to load profile." }, false, status)
            }
        } catch (_: Exception) {
            NativeProfileResult(null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }


    fun getChats(username: String, token: String): NativeChatListResult {
        var connection: HttpURLConnection? = null
        return try {
            val safeUsername = URLEncoder.encode(username, "UTF-8")
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/list/$safeUsername").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val array = response?.optJSONArray("chats")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                val chats = (0 until array.length())
                    .mapNotNull { array.optJSONObject(it) }
                    .sortedByDescending { chat ->
                        parseServerTimestamp(chat.optString("time")) ?: 0L
                    }
                NativeChatListResult(chats, response.optInt("unreadPeople"), "Chats loaded.", true, status)
            } else {
                NativeChatListResult(emptyList(), 0, response?.optString("message").orEmpty().ifBlank { "Unable to load chats." }, false, status)
            }
        } catch (_: Exception) {
            NativeChatListResult(emptyList(), 0, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun getMessages(receiver: String, token: String, limit: Int = 30, before: String? = null): NativeMessagesResult {
        var connection: HttpURLConnection? = null
        return try {
            val query = buildString {
                append("?receiver=").append(URLEncoder.encode(receiver, "UTF-8"))
                append("&limit=").append(limit.coerceIn(1, 50))
                if (!before.isNullOrBlank()) append("&before=").append(URLEncoder.encode(before, "UTF-8"))
            }
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/chat$query").apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val array = response?.optJSONArray("messages")
            if (status in 200..299 && response?.optBoolean("success") == true && array != null) {
                val messages = (0 until array.length()).mapNotNull { array.optJSONObject(it) }
                NativeMessagesResult(
                    messages,
                    response.optBoolean("hasMore"),
                    response.optString("nextCursor").takeIf { it.isNotBlank() && it != "null" },
                    "Messages loaded.",
                    true,
                    status
                )
            } else {
                NativeMessagesResult(emptyList(), false, null, response?.optString("message").orEmpty().ifBlank { "Unable to load messages." }, false, status)
            }
        } catch (_: Exception) {
            NativeMessagesResult(emptyList(), false, null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }


    fun sendTextMessage(receiver: String, text: String, token: String, replyTo: JSONObject? = null): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            val boundary = "2ChatBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/send").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 30000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.bufferedWriter(Charsets.UTF_8).use { writer ->
                fun field(name: String, value: String) {
                    writer.append("--").append(boundary).append("\r\n")
                    writer.append("Content-Disposition: form-data; name=\"").append(name).append("\"\r\n\r\n")
                    writer.append(value).append("\r\n")
                }
                field("receiver", receiver)
                field("text", text)
                if (replyTo != null) {
                    val replyId = replyTo.optString("_id")
                    if (replyId.isNotBlank()) {
                        field("replyTo", replyId)
                        field("replyText", replyTo.optString("text"))
                        field("replyImage", replyTo.optString("image"))
                        field("replyVoice", replyTo.optString("voice"))
                        field("replyUser", replyTo.optString("sender"))
                    }
                }
                writer.append("--").append(boundary).append("--\r\n")
                writer.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(message, if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to send message." }, success, status)
        } catch (_: Exception) {
            NativeSendMessageResult(null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun sendImageMessage(receiver: String, imageBytes: ByteArray, mimeType: String, fileName: String, token: String, replyTo: JSONObject? = null): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            val boundary = "2ChatImageBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/send").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                fun field(name: String, value: String) {
                    output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray(Charsets.UTF_8))
                }
                field("receiver", receiver)
                if (replyTo != null) {
                    val replyId = replyTo.optString("_id")
                    if (replyId.isNotBlank()) {
                        field("replyTo", replyId)
                        field("replyText", replyTo.optString("text"))
                        field("replyImage", replyTo.optString("image"))
                        field("replyVoice", replyTo.optString("voice"))
                        field("replyUser", replyTo.optString("sender"))
                    }
                }
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"file\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: $mimeType\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(imageBytes)
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(message, if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to send photo." }, success, status)
        } catch (_: Exception) {
            NativeSendMessageResult(null, "Could not upload photo. Check your connection and try again.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun sendVoiceMessage(receiver: String, audioBytes: ByteArray, fileName: String, durationSeconds: Int, token: String, replyTo: JSONObject? = null): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            require(audioBytes.isNotEmpty()) { "Voice recording is empty." }
            require(audioBytes.size <= 10 * 1024 * 1024) { "Voice message must be 10 MB or smaller." }
            val boundary = "2ChatVoiceBoundary7MA4YWxkTrZu0gW"
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/voice").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            connection.outputStream.use { output ->
                fun field(name: String, value: String) {
                    output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                    output.write("Content-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray(Charsets.UTF_8))
                }
                field("receiver", receiver)
                field("duration", durationSeconds.coerceAtLeast(0).toString())
                if (replyTo != null) {
                    val replyId = replyTo.optString("_id")
                    if (replyId.isNotBlank()) {
                        field("replyTo", replyId)
                        field("replyText", replyTo.optString("text"))
                        field("replyImage", replyTo.optString("image"))
                        field("replyVoice", replyTo.optString("voice"))
                        field("replyUser", replyTo.optString("sender"))
                    }
                }
                output.write("--$boundary\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Disposition: form-data; name=\"voice\"; filename=\"${NativeMultipartFileName.sanitize(fileName)}\"\r\n".toByteArray(Charsets.UTF_8))
                output.write("Content-Type: audio/mp4\r\n\r\n".toByteArray(Charsets.UTF_8))
                output.write(audioBytes)
                output.write("\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8))
                output.flush()
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(
                message,
                if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to send voice message." },
                success,
                status
            )
        } catch (_: Exception) {
            NativeSendMessageResult(null, "Could not upload voice message. Check your connection and try again.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun reactToMessage(messageId: String, emoji: String, token: String): NativeSendMessageResult {
        var connection: HttpURLConnection? = null
        return try {
            val payload = JSONObject()
                .put("messageId", messageId)
                .put("emoji", emoji)
            connection = openConnection("${NativeApiConfig.baseUrl}/api/messages/react").apply {
                requestMethod = "PUT"
                connectTimeout = 15000
                readTimeout = 25000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val message = response?.optJSONObject("message")
            val success = status in 200..299 && response?.optBoolean("success") == true && message != null
            NativeSendMessageResult(
                message,
                if (success) "" else response?.optString("message").orEmpty().ifBlank { "Unable to react to this message." },
                success,
                status
            )
        } catch (_: Exception) {
            NativeSendMessageResult(null, "Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun deleteMessageForMe(messageId: String, token: String): NativeActionResult =
        performMessageAction("/api/messages/delete/${URLEncoder.encode(messageId, "UTF-8")}", "DELETE", token)

    fun deleteMessageForEveryone(messageId: String, token: String): NativeActionResult =
        performMessageAction("/api/messages/delete-everyone/${URLEncoder.encode(messageId, "UTF-8")}", "PUT", token)

    private fun performMessageAction(path: String, method: String, token: String): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            connection = openConnection("${NativeApiConfig.baseUrl}$path").apply {
                requestMethod = method
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = readResponseBody(stream)
            val response = runCatching { JSONObject(body) }.getOrNull()
            val success = status in 200..299 && response?.optBoolean("success") == true
            NativeActionResult(
                response?.optString("message").orEmpty().ifBlank {
                    if (success) "Message deleted." else "Unable to delete message."
                },
                success,
                status
            )
        } catch (_: Exception) {
            NativeActionResult("Could not connect to 2Chat. Check your connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
    }

    fun login(identifier: String, password: String): NativeLoginResult {
        val payload = JSONObject()
            .put("username", identifier.trim())
            .put("password", password)
        return post("/api/auth/login", payload, "Unable to sign in. Please try again.")
    }

    fun verifyEmailOtp(email: String, otp: String): NativeLoginResult {
        val payload = JSONObject().put("email", email.trim()).put("otp", otp.trim())
        return post("/api/auth/verify-email-otp", payload, "Unable to verify your email.")
    }

    fun resendEmailOtp(email: String): NativeActionResult {
        return postAction("/api/auth/resend-email-otp", JSONObject().put("email", email.trim()))
    }

    private fun postAction(path: String, payload: JSONObject): NativeActionResult {
        var connection: HttpURLConnection? = null
        return try {
            connection = openConnection("${NativeApiConfig.baseUrl}$path").apply {
                requestMethod = "POST"
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = runCatching { JSONObject(readResponseBody(stream)) }.getOrNull()
            NativeActionResult(response?.optString("message").orEmpty().ifBlank { "Unable to resend verification code." }, status in 200..299 && response?.optBoolean("success", false) == true, status)
        } catch (_: Exception) {
            NativeActionResult("Could not connect to 2Chat. Check your internet connection.", false, -1)
        } finally {
            releaseConnection(connection)
        }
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
        if (referralCode.isNotBlank()) payload.put("referralCode", referralCode.trim())
        return post("/api/auth/register", payload, "Unable to create your account. Please try again.")
    }

    private fun post(path: String, payload: JSONObject, fallbackMessage: String): NativeLoginResult {
        var connection: HttpURLConnection? = null
        return try {
            connection = openConnection("${NativeApiConfig.baseUrl}$path").apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 25000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = readResponseBody(stream)
            val response = runCatching { JSONObject(responseText) }.getOrNull()
                ?: return NativeLoginResult(null, null, "The server returned an unreadable response.", false)
            val succeeded = status in 200..299 && response.optBoolean("success", false)
            if (!succeeded) {
                NativeLoginResult(
                    null, null, response.optString("message").ifBlank { fallbackMessage }, false,
                    requiresEmailVerification = response.optBoolean("requiresEmailVerification", false),
                    email = response.optString("email").takeIf { it.isNotBlank() }
                )
            } else {
                val user = response.optJSONObject("user")
                val token = response.optString("token").takeIf { it.isNotBlank() }
                val username = user?.optString("username")?.takeIf { it.isNotBlank() }
                NativeLoginResult(
                    token,
                    username,
                    response.optString("message").ifBlank { "Signed in successfully." },
                    token != null && username != null,
                    requiresEmailVerification = response.optBoolean("requiresEmailVerification", false),
                    email = response.optString("email").takeIf { it.isNotBlank() }
                )
            }
        } catch (_: Exception) {
            NativeLoginResult(null, null, "Could not connect to 2Chat. Check your internet connection and try again.", false)
        } finally {
            releaseConnection(connection)
        }
    }


internal data class NativePaymentInitResult(
    val payment: JSONObject?,
    val message: String,
    val success: Boolean,
    val httpStatus: Int
)

internal object NativeVerificationInputPolicy {
    fun isPublicHttpUrl(value: String): Boolean = runCatching {
        val uri = java.net.URI(value)
        (uri.scheme.equals("https", true) || uri.scheme.equals("http", true)) &&
            !uri.host.isNullOrBlank() && uri.userInfo == null && uri.fragment == null
    }.getOrDefault(false)

    fun isTrustedPaystackCheckout(value: String): Boolean = runCatching {
        val uri = java.net.URI(value)
        uri.scheme.equals("https", true) &&
            uri.host.equals("checkout.paystack.com", true) &&
            uri.userInfo == null && uri.port in setOf(-1, 443) && uri.fragment == null &&
            uri.rawPath.orEmpty().length > 1
    }.getOrDefault(false)
}
}
