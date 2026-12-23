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
    fun prependIgnoresVideosWithoutAnId() {
        val viewModel = NativeShortsViewModel()

        viewModel.prepend(org.json.JSONObject().put("caption", "No id"))

        assertTrue(viewModel.state.value.videos.isEmpty())
    }

    @Test
    fun prependDoesNotInsertTheSameVideoTwice() {
        val viewModel = NativeShortsViewModel()
        val video = org.json.JSONObject().put("_id", "short-1").put("caption", "First")

        viewModel.prepend(video)
        viewModel.prepend(org.json.JSONObject().put("_id", "short-1").put("caption", "Duplicate"))

        assertEquals(1, viewModel.state.value.videos.size)
        assertEquals("First", viewModel.state.value.videos.single().optString("caption"))
    }

    @Test
    fun prependAddsNewVideoAtTheTopWithoutDroppingExistingVideos() {
        val viewModel = NativeShortsViewModel()
        val first = org.json.JSONObject().put("_id", "short-1")
        val second = org.json.JSONObject().put("_id", "short-2")

        viewModel.prepend(first)
        viewModel.prepend(second)

        assertEquals(listOf("short-2", "short-1"), viewModel.state.value.videos.map { it.optString("_id") })
    }
}
