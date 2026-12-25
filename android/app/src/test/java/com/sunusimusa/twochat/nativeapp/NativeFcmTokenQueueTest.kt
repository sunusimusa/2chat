package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeFcmTokenQueueTest {
    @Test
    fun newestRefreshReplacesOlderPendingToken() {
        val queue = NativeFcmTokenQueue()

        queue.offer("token-1")
        queue.offer(" token-2 ")

        assertEquals("token-2", queue.take())
        assertFalse(queue.hasPending())
    }

    @Test
    fun olderLookupCannotOverwriteNewerRefresh() {
        val queue = NativeFcmTokenQueue()

        queue.offer("refreshed-token")
        queue.offerIfEmpty("older-lookup-token")

        assertEquals("refreshed-token", queue.take())
    }

    @Test
    fun lookupTokenIsUsedWhenNoRefreshIsQueued() {
        val queue = NativeFcmTokenQueue()

        queue.offerIfEmpty("fetched-token")

        assertEquals("fetched-token", queue.take())
    }

    @Test
    fun blankTokensAreIgnoredAndClearDropsPendingValue() {
        val queue = NativeFcmTokenQueue()

        queue.offer(" ")
        assertFalse(queue.hasPending())
        assertNull(queue.take())

        queue.offer("token")
        queue.clear()

        assertFalse(queue.hasPending())
        assertNull(queue.take())
    }
}
