package com.sunusimusa.twochat.nativeapp

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class NativeGroupConversationViewModelTest {
    @Test
    fun startsWithAnEmptyIdleGroupConversation() {
        val viewModel = NativeGroupConversationViewModel()
        val state = viewModel.state.value

        assertNull(state.groupId)
        assertEquals(emptyList<JSONObject>(), state.messages)
        assertFalse(state.loading)
        assertFalse(state.hasMore)
        assertNull(state.cursor)
        assertFalse(state.loadingOlder)
        assertEquals("", state.error)
    }

    @Test
    fun rejectsLoadWhenSessionIsMissing() {
        val viewModel = NativeGroupConversationViewModel()

        viewModel.load(groupId = "group-1", token = "")

        assertEquals("group-1", viewModel.state.value.groupId)
        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view this group.", viewModel.state.value.error)
    }

    @Test
    fun clearResetsGroupConversationAndPagination() {
        val viewModel = NativeGroupConversationViewModel()

        viewModel.load(groupId = "group-1", token = "")
        viewModel.clear()

        val state = viewModel.state.value
        assertNull(state.groupId)
        assertEquals(emptyList<JSONObject>(), state.messages)
        assertFalse(state.loading)
        assertFalse(state.hasMore)
        assertNull(state.cursor)
        assertFalse(state.loadingOlder)
        assertEquals("", state.error)
    }
}
