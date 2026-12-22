package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class NativeApiConfigTest {
    @Test
    fun trimsWhitespaceAndTrailingSlash() {
        assertEquals(
            "https://api.example.com/v1",
            NativeApiConfig.validateBaseUrl("  https://api.example.com/v1///  ")
        )
    }

    @Test
    fun acceptsHttpsWithExplicitPort() {
        assertEquals(
            "https://api.example.com:8443",
            NativeApiConfig.validateBaseUrl("https://api.example.com:8443/")
        )
    }

    @Test
    fun rejectsCleartextHttp() {
        assertThrows(IllegalArgumentException::class.java) {
            NativeApiConfig.validateBaseUrl("http://api.example.com")
        }
    }

    @Test
    fun rejectsMissingHostAndMalformedUrls() {
        listOf("https:///missing-host", "not-a-url", "https://").forEach { value ->
            assertThrows(IllegalArgumentException::class.java) {
                NativeApiConfig.validateBaseUrl(value)
            }
        }
    }

    @Test
    fun rejectsCredentialsQueryAndFragment() {
        listOf(
            "https://user:password@api.example.com",
            "https://api.example.com?token=secret",
            "https://api.example.com#fragment"
        ).forEach { value ->
            assertThrows(IllegalArgumentException::class.java) {
                NativeApiConfig.validateBaseUrl(value)
            }
        }
    }
}
