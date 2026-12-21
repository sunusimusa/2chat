package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeSessionRestorePolicyTest {
    @Test
    fun keepsSessionWhenProfileRequestSucceeds() {
        assertTrue(shouldKeepStoredSession(true, true, 200))
    }

    @Test
    fun keepsSessionDuringTemporaryNetworkOrServerFailure() {
        assertTrue(shouldKeepStoredSession(true, true, null))
        assertTrue(shouldKeepStoredSession(true, true, 500))
        assertTrue(shouldKeepStoredSession(true, true, 503))
    }

    @Test
    fun clearsSessionWhenServerRejectsAuthentication() {
        assertFalse(shouldKeepStoredSession(true, true, 401))
        assertFalse(shouldKeepStoredSession(true, true, 403))
    }

    @Test
    fun clearsSessionWhenStoredCredentialsAreIncomplete() {
        assertFalse(shouldKeepStoredSession(false, true, null))
        assertFalse(shouldKeepStoredSession(true, false, null))
        assertFalse(shouldKeepStoredSession(false, false, 200))
    }
}
