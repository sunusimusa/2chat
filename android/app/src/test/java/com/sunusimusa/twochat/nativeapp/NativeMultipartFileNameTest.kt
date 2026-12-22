package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class NativeMultipartFileNameTest {
    @Test
    fun replacesHeaderAndPathControlCharacters() {
        assertEquals(
            "photo____evil_.jpg",
            NativeMultipartFileName.sanitize("photo\r\n\";evil/.jpg")
        )
    }

    @Test
    fun removesPathSeparatorsAndLimitsLength() {
        val result = NativeMultipartFileName.sanitize("../" + "a".repeat(150) + ".mp4")
        assertEquals(100, result.length)
        assertEquals(false, result.contains('/'))
        assertEquals(false, result.contains('\\'))
    }

    @Test
    fun usesSafeFallbackForEmptyOrUnsafeNames() {
        assertEquals("upload.bin", NativeMultipartFileName.sanitize("\r\n\"/"))
        assertEquals("my_file.png", NativeMultipartFileName.sanitize("my file.png"))
    }
}
