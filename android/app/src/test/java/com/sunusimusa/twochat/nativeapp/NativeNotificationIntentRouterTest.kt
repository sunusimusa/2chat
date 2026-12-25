package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativeNotificationIntentRouterTest {
    @Test
    fun incomingCallRequiresCallerAndCallId() {
        assertEquals(
            NativeNotificationTarget.IncomingCall("alice", "call-123"),
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "incoming_call", "caller" to " alice ", "callId" to " call-123 ")
            )
        )
        assertNull(
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "incoming_call", "caller" to "alice")
            )
        )
    }

    @Test
    fun pagePostRequiresUsernameAndAllowsMissingPostId() {
        assertEquals(
            NativeNotificationTarget.PagePost("2chat", "post-9"),
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "page_post", "pageUsername" to " 2chat ", "pagePostId" to " post-9 ")
            )
        )
        assertEquals(
            NativeNotificationTarget.PagePost("2chat", null),
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "page_post", "pageUsername" to "2chat", "pagePostId" to " ")
            )
        )
        assertNull(
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "page_post", "pagePostId" to "post-9")
            )
        )
    }

    @Test
    fun genericNotificationPayloadKeepsOptionalNotificationId() {
        assertEquals(
            NativeNotificationTarget.NotificationCenter("notification-4"),
            NativeNotificationIntentRouter.parse(
                mapOf("type" to "notification", "notificationId" to " notification-4 ")
            )
        )
        assertEquals(
            NativeNotificationTarget.NotificationCenter(null),
            NativeNotificationIntentRouter.parse(mapOf("type" to "message"))
        )
    }

    @Test
    fun unknownOrMissingTypeIsIgnored() {
        assertNull(NativeNotificationIntentRouter.parse(emptyMap()))
        assertNull(NativeNotificationIntentRouter.parse(mapOf("type" to "unknown")))
    }
}
