package com.sunusimusa.twochat.nativeapp

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream

/**
 * Reads API JSON responses with a strict byte limit before decoding or parsing.
 */
internal object NativeResponseBodyReader {
    const val MAX_RESPONSE_BYTES = 2 * 1024 * 1024

    fun read(stream: InputStream?): String {
        if (stream == null) return ""
        return stream.use { input ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            var total = 0
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (count > MAX_RESPONSE_BYTES - total) {
                    throw IOException("Native API response exceeded the allowed size.")
                }
                total += count
                output.write(buffer, 0, count)
            }
            output.toString(Charsets.UTF_8.name())
        }
    }
}
