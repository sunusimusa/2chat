package com.sunusimusa.twochat.nativeapp

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class NativeConversationViewModelTest {
    @Test
    fun startsWithAnEmptyIdleConversation() {
        val viewModel = NativeConversationViewModel()
        val state = viewModel.state.value

        assertNull(state.receiver)
        assertEquals(emptyList<JSONObject>(), state.messages)
        assertFalse(state.loading)
        assertEquals("", state.error)
        assertFalse(state.hasMore)
        assertNull(state.cursor)
    }

    @Test
    fun rejectsLoadWhenSessionIsMissing() {
        val viewModel = NativeConversationViewModel()

        viewModel.load(receiver = "amina", token = "")

        assertEquals("amina", viewModel.state.value.receiver)
        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view this conversation.", viewModel.state.value.error)
    }

    @Test
    fun clearResetsConversationAndInvalidatesPendingRequests() {
        val viewModel = NativeConversationViewModel()

        viewModel.load(receiver = "amina", token = "")
        viewModel.clear()

        assertNull(viewModel.state.value.receiver)
        assertEquals(emptyList<JSONObject>(), viewModel.state.value.messages)
        assertFalse(viewModel.state.value.loading)
        assertEquals("", viewModel.state.value.error)
        assertFalse(viewModel.state.value.hasMore)
        assertNull(viewModel.state.value.cursor)
    }
}
