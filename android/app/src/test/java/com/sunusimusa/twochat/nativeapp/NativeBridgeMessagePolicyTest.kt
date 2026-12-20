package com.sunusimusa.twochat.nativeapp

import com.sunusimusa.twochat.NativeBridgeMessagePolicy
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeBridgeMessagePolicyTest {
    @Test
    fun acceptsOnlyTrustedMainFrameOrigin() {
        assertTrue(NativeBridgeMessagePolicy.isAllowedMessage("https://twochat-vg3s.onrender.com", true))
        assertTrue(NativeBridgeMessagePolicy.isAllowedMessage("HTTPS://TWOCHAT-VG3S.ONRENDER.COM:443", true))
    }

    @Test
    fun rejectsSubframesEvenWhenTheyShareTrustedOrigin() {
        assertFalse(NativeBridgeMessagePolicy.isAllowedMessage("https://twochat-vg3s.onrender.com", false))
    }

    @Test
    fun rejectsUntrustedOriginsAndNonOriginUris() {
        listOf(
            "http://twochat-vg3s.onrender.com",
            "https://twochat-vg3s.onrender.com.attacker.example",
            "https://attacker.example",
            "https://twochat-vg3s.onrender.com:8443",
            "https://user@twochat-vg3s.onrender.com",
            "https://twochat-vg3s.onrender.com/path",
            "https://twochat-vg3s.onrender.com?next=attacker",
            "file:///android_asset/index.html",
            "not a url",
            ""
        ).forEach { origin ->
            assertFalse(origin, NativeBridgeMessagePolicy.isAllowedMessage(origin, true))
        }
        assertFalse(NativeBridgeMessagePolicy.isAllowedMessage(null, true))
    }
}
