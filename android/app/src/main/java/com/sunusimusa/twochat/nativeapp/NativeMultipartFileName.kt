package com.sunusimusa.twochat.nativeapp

/**
 * Sanitizes a picker/provider-supplied filename before placing it in a multipart
 * Content-Disposition header. Header parameters must never contain CR/LF,
 * quotes, path separators, or arbitrary control characters.
 */
internal object NativeMultipartFileName {
    fun sanitize(value: String): String {
        val normalized = value
            .replace(Regex("[^A-Za-z0-9._-]"), "_")
            .trim('_', '.', '-')
            .take(100)
        return normalized.ifBlank { "upload.bin" }
    }
}
