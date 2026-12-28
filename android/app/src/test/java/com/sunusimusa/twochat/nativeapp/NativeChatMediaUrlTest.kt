package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeChatMediaUrlTest {
    @Test
    fun acceptsTrustedCloudinaryAndBackblazeDeliveryUrls() {
        assertTrue(isTrustedChatMediaUrl("https://res.cloudinary.com/demo/image/upload/photo.jpg"))
        assertTrue(isTrustedChatMediaUrl("HTTPS://RES.CLOUDINARY.COM/demo/video/upload/clip.mp4"))
        assertTrue(isTrustedChatMediaUrl("https://res.cloudinary.com:443/demo/audio/upload/voice.m4a"))
        assertTrue(isTrustedChatMediaUrl("https://s3.us-east-005.backblazeb2.com/2chat-media-upload/2chat/chat-images/photo.jpg?X-Amz-Signature=test"))
        assertTrue(isTrustedChatMediaUrl("https://s3.us-east-005.backblazeb2.com/2chat-media-upload/2chat/chat-voice/voice.webm"))
    }

    @Test
    fun rejectsLookalikeHostsAndUntrustedSchemes() {
        listOf(
            "http://res.cloudinary.com/demo/photo.jpg",
            "https://res.cloudinary.com.evil.example/demo/photo.jpg",
            "https://evil-res.cloudinary.com/demo/photo.jpg",
            "https://s3.us-east-005.backblazeb2.com.evil.example/bucket/photo.jpg",
            "https://evil-backblazeb2.com/bucket/photo.jpg",
            "https://cloudinary.com/demo/photo.jpg",
            "file:///data/local/tmp/photo.jpg",
            "javascript:alert(1)"
        ).forEach { assertFalse("Should reject $it", isTrustedChatMediaUrl(it)) }
    }

    @Test
    fun rejectsCredentialsAndUnexpectedPorts() {
        listOf(
            "https://user@res.cloudinary.com/demo/photo.jpg",
            "https://user:pass@res.cloudinary.com/demo/photo.jpg",
            "https://res.cloudinary.com:8443/demo/photo.jpg",
            "https://s3.us-east-005.backblazeb2.com:8443/bucket/photo.jpg",
            "https://user@s3.us-east-005.backblazeb2.com/bucket/photo.jpg"
        ).forEach { assertFalse("Should reject $it", isTrustedChatMediaUrl(it)) }
    }

    @Test
    fun rejectsMalformedAndRelativeUrls() {
        listOf("", "not-a-url", "/demo/photo.jpg", "https:///demo/photo.jpg").forEach {
            assertFalse("Should reject $it", isTrustedChatMediaUrl(it))
        }
    }
}
