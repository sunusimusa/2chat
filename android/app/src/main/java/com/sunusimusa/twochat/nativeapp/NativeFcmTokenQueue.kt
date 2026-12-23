package com.sunusimusa.twochat.nativeapp

/**
 * Main-thread-owned, latest-value queue for FCM registration.
 *
 * FCM refreshes are state updates rather than independent jobs: when several
 * refreshes arrive during a request, only the newest token needs registration.
 */
internal class NativeFcmTokenQueue {
    private var pendingToken: String? = null

    fun offer(token: String?) {
        val normalized = token?.trim().orEmpty()
        if (normalized.isNotEmpty()) pendingToken = normalized
    }

    /** Preserve a newer broadcast token if an older asynchronous lookup finishes later. */
    fun offerIfEmpty(token: String?) {
        if (pendingToken.isNullOrBlank()) offer(token)
    }

    fun take(): String? = pendingToken.also { pendingToken = null }

    fun hasPending(): Boolean = !pendingToken.isNullOrBlank()

    fun clear() {
        pendingToken = null
    }
}
