package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativePageInputPolicyTest {
    @Test
    fun acceptsValidPageIdentityFields() {
        assertNull(NativePageInputPolicy.validate("Sunusi Studio", "sunusi.studio", "Business"))
        assertNull(NativePageInputPolicy.validate("2Chat Services", "twochat_services", "Technology"))
        assertNull(NativePageInputPolicy.validate("Musa Media", "musa-media9", "Media"))
    }

    @Test
    fun rejectsShortOrLongPageNamesAndCategories() {
        assertEquals("Page name must be 2–80 characters.", NativePageInputPolicy.validate("A", "validpage", "Business"))
        assertEquals("Page category must be 2–60 characters.", NativePageInputPolicy.validate("Valid Page", "validpage", "A"))
        assertEquals("Page name must be 2–80 characters.", NativePageInputPolicy.validate("x".repeat(81), "validpage", "Business"))
    }

    @Test
    fun rejectsReservedAndMalformedHandles() {
        assertEquals(
            "Choose a valid Page username (3–30 letters, numbers, dots, underscores or hyphens).",
            NativePageInputPolicy.validate("Valid Page", "admin", "Business")
        )
        listOf("ab", ".validpage", "validpage.", "bad handle", "bad@", "a".repeat(31)).forEach { handle ->
            assertEquals(
                "Choose a valid Page username (3–30 letters, numbers, dots, underscores or hyphens).",
                NativePageInputPolicy.validate("Valid Page", handle, "Business")
            )
        }
    }

    @Test
    fun validatesTrimmedInput() {
        assertNull(NativePageInputPolicy.validate("  Valid Page  ", "  valid.page  ", "  Business  "))
    }
}
