package com.sunusimusa.twochat.nativeapp

/**
 * A temporary API/network failure must not erase a locally stored session.
 * Only missing credentials or an explicit authentication rejection invalidate it.
 */
internal fun shouldKeepStoredSession(
    hasToken: Boolean,
    hasUsername: Boolean,
    profileHttpStatus: Int?
): Boolean {
    if (!hasToken || !hasUsername) return false
    return profileHttpStatus != 401 && profileHttpStatus != 403
}
