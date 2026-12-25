package com.sunusimusa.twochat.nativeapp

/**
 * Validated destination extracted from an FCM data payload or a persisted
 * notification record. Parsing is Android-independent so routing can be
 * tested without changing the active production notification target.
 */
internal sealed class NativeNotificationTarget {
    data class IncomingCall(val caller: String, val callId: String) : NativeNotificationTarget()
    data class Page(val username: String, val postId: String?) : NativeNotificationTarget()
    data class Chat(val username: String) : NativeNotificationTarget()
    data class Post(val postId: String) : NativeNotificationTarget()
    data class NotificationCenter(val notificationId: String?) : NativeNotificationTarget()
}

internal object NativeNotificationIntentRouter {
    private val safeUsername = Regex("^[A-Za-z0-9][A-Za-z0-9._-]{1,28}[A-Za-z0-9]$")
    private val safeObjectId = Regex("^[a-fA-F0-9]{24}$")
    private val safeCallId = Regex("^[A-Za-z0-9._:-]{1,128}$")

    /** Parse FCM data keys used by MyFirebaseMessagingService. */
    fun parsePush(data: Map<String, String>): NativeNotificationTarget? {
        return when (data["type"]?.trim()?.lowercase()) {
            "incoming_call" -> {
                val caller = cleanUsername(data["caller"]) ?: return null
                val callId = data["callId"]?.trim()?.takeIf(safeCallId::matches) ?: return null
                NativeNotificationTarget.IncomingCall(caller, callId)
            }
            "page_post" -> {
                val username = cleanUsername(data["pageUsername"]) ?: return null
                val postId = data["pagePostId"]?.trim()?.takeIf(safeObjectId::matches)
                NativeNotificationTarget.Page(username, postId)
            }
            else -> null
        }
    }

    /** Parse persisted Notification model fields and mirror notification.js click behavior. */
    fun parseNotification(data: Map<String, String>): NativeNotificationTarget? {
        val type = data["type"]?.trim()?.lowercase() ?: return null
        val sender = cleanUsername(data["sender"])
        val pageUsername = cleanUsername(data["pageUsername"])
            ?: if (type == "page_post") sender else null
        val pageTypes = setOf("page_post", "page_follow", "page_like", "page_comment")

        return when {
            type in pageTypes && pageUsername != null -> NativeNotificationTarget.Page(
                username = pageUsername,
                postId = data["pagePostId"]?.trim()?.takeIf(safeObjectId::matches)
            )
            type in pageTypes -> NativeNotificationTarget.NotificationCenter(cleanId(data["notificationId"]))
            type == "missed_call" && sender != null -> NativeNotificationTarget.Chat(sender)
            type in setOf("like", "comment", "reply") -> {
                val postId = data["postId"]?.trim()?.takeIf(safeObjectId::matches)
                    ?: return NativeNotificationTarget.NotificationCenter(cleanId(data["notificationId"]))
                NativeNotificationTarget.Post(postId)
            }
            type in setOf("like", "comment", "reply", "follow", "message", "missed_call") ->
                NativeNotificationTarget.NotificationCenter(cleanId(data["notificationId"]))
            else -> null
        }
    }

    private fun cleanUsername(value: String?): String? =
        value?.trim()?.takeIf(safeUsername::matches)

    private fun cleanId(value: String?): String? =
        value?.trim()?.takeIf(safeObjectId::matches)
}
