package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativeNotificationIntentRouterTest {
    private val postId = "507f1f77bcf86cd799439011"

    @Test
    fun incomingCallRequiresValidCallerAndCallId() {
        assertEquals(
            NativeNotificationTarget.IncomingCall("alice", "call-123"),
            NativeNotificationIntentRouter.parsePush(
                mapOf("type" to "incoming_call", "caller" to " alice ", "callId" to " call-123 ")
            )
        )
        assertNull(NativeNotificationIntentRouter.parsePush(mapOf("type" to "incoming_call", "caller" to "alice")))
        assertNull(
            NativeNotificationIntentRouter.parsePush(
                mapOf("type" to "incoming_call", "caller" to "alice", "callId" to "bad call id")
            )
        )
    }

    @Test
    fun pagePostPushRequiresValidUsernameAndRejectsMalformedPostId() {
        assertEquals(
            NativeNotificationTarget.Page("2chat", postId),
            NativeNotificationIntentRouter.parsePush(
                mapOf("type" to "page_post", "pageUsername" to " 2chat ", "pagePostId" to postId)
            )
        )
        assertEquals(
            NativeNotificationTarget.Page("2chat", null),
            NativeNotificationIntentRouter.parsePush(
                mapOf("type" to "page_post", "pageUsername" to "2chat", "pagePostId" to "not-an-id")
            )
        )
        assertNull(NativeNotificationIntentRouter.parsePush(mapOf("type" to "page_post", "pagePostId" to postId)))
    }

    @Test
    fun pageNotificationTypesRouteToPageAndPagePostCanFallbackToSender() {
        listOf("page_post", "page_follow", "page_like", "page_comment").forEach { type ->
            assertEquals(
                NativeNotificationTarget.Page("samplepage", null),
                NativeNotificationIntentRouter.parseNotification(
                    mapOf("type" to type, "pageUsername" to "samplepage")
                )
            )
        }
        assertEquals(
            NativeNotificationTarget.Page("samplepage", postId),
            NativeNotificationIntentRouter.parseNotification(
                mapOf("type" to "page_post", "sender" to "samplepage", "pagePostId" to postId)
            )
        )
    }

    @Test
    fun missedCallRoutesToChatAndPostActivityRoutesToPost() {
        assertEquals(
            NativeNotificationTarget.Chat("alice"),
            NativeNotificationIntentRouter.parseNotification(mapOf("type" to "missed_call", "sender" to "alice"))
        )
        listOf("like", "comment", "reply").forEach { type ->
            assertEquals(
                NativeNotificationTarget.Post(postId),
                NativeNotificationIntentRouter.parseNotification(mapOf("type" to type, "postId" to postId))
            )
        }
    }

    @Test
    fun genericNotificationsAndUnknownTypesAreHandledSafely() {
        assertEquals(
            NativeNotificationTarget.NotificationCenter(null),
            NativeNotificationIntentRouter.parseNotification(mapOf("type" to "message"))
        )
        assertNull(NativeNotificationIntentRouter.parseNotification(emptyMap()))
        assertNull(NativeNotificationIntentRouter.parseNotification(mapOf("type" to "unsupported")))
    }
    @Test
    fun malformedPageNotificationFallsBackToNotificationCenter() {
        listOf("page_post", "page_follow", "page_like", "page_comment").forEach { type ->
            assertEquals(
                NativeNotificationTarget.NotificationCenter(null),
                NativeNotificationIntentRouter.parseNotification(
                    mapOf("type" to type, "pageUsername" to "bad username")
                )
            )
        }
    }

    @Test
    fun pageAndUsernamesRespectBackendMinimumLength() {
        assertEquals(
            NativeNotificationTarget.Page("abc", null),
            NativeNotificationIntentRouter.parseNotification(
                mapOf("type" to "page_follow", "pageUsername" to "abc")
            )
        )
        assertEquals(
            NativeNotificationTarget.NotificationCenter(null),
            NativeNotificationIntentRouter.parseNotification(
                mapOf("type" to "page_follow", "pageUsername" to "ab")
            )
        )
    }

}
