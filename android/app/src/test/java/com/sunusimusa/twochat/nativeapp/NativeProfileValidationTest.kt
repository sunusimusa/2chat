package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeProfileValidationTest {
    @Test
    fun acceptsServerCompatibleUsernames() {
        assertTrue(NativeProfileValidation.isValidUsername("sunusi"))
        assertTrue(NativeProfileValidation.isValidUsername("sunusi.musa"))
        assertTrue(NativeProfileValidation.isValidUsername("user_name-2"))
        assertTrue(NativeProfileValidation.isValidUsername("a" + "b".repeat(28) + "9"))
    }

    @Test
    fun rejectsInvalidLengthAndCharacters() {
        assertFalse(NativeProfileValidation.isValidUsername("ab"))
        assertFalse(NativeProfileValidation.isValidUsername("a" + "b".repeat(29) + "9"))
        assertFalse(NativeProfileValidation.isValidUsername(".sunusi"))
        assertFalse(NativeProfileValidation.isValidUsername("sunusi."))
        assertFalse(NativeProfileValidation.isValidUsername("sunusi musa"))
        assertFalse(NativeProfileValidation.isValidUsername("sunusi@"))
        assertFalse(NativeProfileValidation.isValidUsername("   "))
    }

    @Test
    fun trimsSurroundingWhitespaceLikeTheSaveAction() {
        assertTrue(NativeProfileValidation.isValidUsername("  sunusi  "))
    }
}
