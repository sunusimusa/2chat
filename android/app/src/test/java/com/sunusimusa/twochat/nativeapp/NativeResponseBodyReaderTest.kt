package com.sunusimusa.twochat.nativeapp

import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeResponseBodyReaderTest {
    @Test
    fun nullStreamReturnsEmptyBody() {
        assertEquals("", NativeResponseBodyReader.read(null))
    }

    @Test
    fun readsUtf8Response() {
        assertEquals(
            """{"message":"sannu"}""",
            NativeResponseBodyReader.read(ByteArrayInputStream("""{"message":"sannu"}""".toByteArray(Charsets.UTF_8)))
        )
    }

    @Test
    fun acceptsBodyAtExactLimit() {
        val body = ByteArray(NativeResponseBodyReader.MAX_RESPONSE_BYTES) { 'a'.code.toByte() }
        assertEquals(NativeResponseBodyReader.MAX_RESPONSE_BYTES, NativeResponseBodyReader.read(ByteArrayInputStream(body)).length)
    }

    @Test
    fun rejectsBodyLargerThanLimit() {
        val body = ByteArray(NativeResponseBodyReader.MAX_RESPONSE_BYTES + 1) { 'a'.code.toByte() }
        assertThrows(IOException::class.java) {
            NativeResponseBodyReader.read(ByteArrayInputStream(body))
        }
    }

    @Test
    fun closesStreamAfterReading() {
        var closed = false
        val stream = object : InputStream() {
            private val delegate = ByteArrayInputStream("ok".toByteArray())
            override fun read(): Int = delegate.read()
            override fun close() {
                closed = true
                delegate.close()
            }
        }
        NativeResponseBodyReader.read(stream)
        assertTrue(closed)
    }
}
