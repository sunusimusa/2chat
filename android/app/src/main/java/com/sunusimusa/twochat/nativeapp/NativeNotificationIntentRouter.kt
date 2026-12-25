package com.sunusimusa.twochat.nativeapp

/**
 * Validated destination extracted from an FCM data payload.
 *
 * This parser is deliberately independent of Android Activity and navigation
 * APIs so payload handling can be tested before any production routing changes.
 */
internal sealed class NativeNotificationTarget {
    data class IncomingCall(val caller: String, val callId: String) : NativeNotificationTarget()
    data class PagePost(val username: String, val postId: String?) : NativeNotificationTarget()
    data class NotificationCenter(val notificationId: String?) : NativeNotificationTarget()
}

internal object NativeNotificationIntentRouter {
    fun parse(data: Map<String, String>): NativeNotificationTarget? {
        return when (data["type"]?.trim()?.lowercase()) {
            "incoming_call" -> {
                val caller = data["caller"]?.trim().orEmpty()
                val callId = data["callId"]?.trim().orEmpty()
                if (caller.isEmpty() || callId.isEmpty()) null
                else NativeNotificationTarget.IncomingCall(caller, callId)
            }
            "page_post" -> {
                val username = data["pageUsername"]?.trim().orEmpty()
                if (username.isEmpty()) null
                else NativeNotificationTarget.PagePost(
                    username = username,
                    postId = data["pagePostId"]?.trim()?.takeIf(String::isNotEmpty)
                )
            }
            "notification", "message", "chat_message" ->
                NativeNotificationTarget.NotificationCenter(
                    data["notificationId"]?.trim()?.takeIf(String::isNotEmpty)
                )
            else -> null
        }
    }
}
