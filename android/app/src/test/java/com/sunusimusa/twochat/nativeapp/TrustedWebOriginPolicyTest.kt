package com.sunusimusa.twochat.nativeapp

import com.sunusimusa.twochat.TrustedWebOriginPolicy
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TrustedWebOriginPolicyTest {
    @Test
    fun acceptsOnlyTheExactHttpsOrigin() {
        assertTrue(TrustedWebOriginPolicy.isTrustedUrl("https://twochat-vg3s.onrender.com/home.html"))
        assertTrue(TrustedWebOriginPolicy.isTrustedUrl("HTTPS://TWOCHAT-VG3S.ONRENDER.COM:443/chat.html"))
    }

    @Test
    fun rejectsLookalikeHostsAndUntrustedPorts() {
        listOf(
            "https://twochat-vg3s.onrender.com.attacker.example/",
            "https://attacker-twochat-vg3s.onrender.com/",
            "https://twochat-vg3s.onrender.com:8443/",
            "http://twochat-vg3s.onrender.com/",
            "javascript:alert(1)",
            "file:///android_asset/index.html"
        ).forEach { value ->
            assertFalse(value, TrustedWebOriginPolicy.isTrustedUrl(value))
        }
    }

    @Test
    fun rejectsCredentialsAndMalformedUrls() {
        listOf(
            "https://user@twochat-vg3s.onrender.com/",
            "https://twochat-vg3s.onrender.com:invalid/",
            "not a url",
            ""
        ).forEach { value ->
            assertFalse(value, TrustedWebOriginPolicy.isTrustedUrl(value))
        }
        assertFalse(TrustedWebOriginPolicy.isTrustedUrl(null))
    }
}
