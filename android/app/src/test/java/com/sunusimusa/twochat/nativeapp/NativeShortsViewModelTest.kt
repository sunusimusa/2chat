package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeShortsViewModelTest {
    @Test
    fun startsWithAnEmptyIdleFeed() {
        val viewModel = NativeShortsViewModel()
        val state = viewModel.state.value

        assertTrue(state.videos.isEmpty())
        assertTrue(state.savedVideoIds.isEmpty())
        assertFalse(state.loading)
        assertEquals("", state.error)
    }

    @Test
    fun missingSessionDoesNotStartAFeedRequest() {
        val viewModel = NativeShortsViewModel()

        viewModel.load("")

        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view Shorts.", viewModel.state.value.error)
    }

    @Test
    fun clearResetsFeedAndInvalidatesPendingRequests() {
        val viewModel = NativeShortsViewModel()
        viewModel.load("")

        viewModel.clear()

        assertTrue(viewModel.state.value.videos.isEmpty())
        assertTrue(viewModel.state.value.savedVideoIds.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertEquals("", viewModel.state.value.error)
    }
    @Test
    fun feedPolicyRejectsBlankIds() {
        assertFalse(NativeShortsFeedPolicy.shouldPrepend(listOf("short-1"), ""))
        assertFalse(NativeShortsFeedPolicy.shouldPrepend(emptyList(), " "))
    }

    @Test
    fun feedPolicyRejectsDuplicateIds() {
        assertFalse(NativeShortsFeedPolicy.shouldPrepend(listOf("short-1", "short-2"), "short-1"))
    }

    @Test
    fun feedPolicyAllowsNewIds() {
        assertTrue(NativeShortsFeedPolicy.shouldPrepend(listOf("short-1"), "short-2"))
    }
}
