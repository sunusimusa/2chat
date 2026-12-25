package com.sunusimusa.twochat.nativeapp

/** Mirrors the server's username rules so invalid edits are caught before submission. */
internal object NativeProfileValidation {
    private val usernamePattern = Regex("^[a-zA-Z0-9][a-zA-Z0-9._-]{1,28}[a-zA-Z0-9]$")

    fun isValidUsername(value: String): Boolean = usernamePattern.matches(value.trim())
}
