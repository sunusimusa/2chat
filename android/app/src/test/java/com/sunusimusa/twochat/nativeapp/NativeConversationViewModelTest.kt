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

        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view this conversation.", viewModel.state.value.error)
    }

    @Test
    fun appendUpdateRemoveAndClearKeepConversationStateConsistent() {
        val viewModel = NativeConversationViewModel()
        val first = JSONObject().put("_id", "message-1").put("text", "Hello")
        val second = JSONObject().put("_id", "message-2").put("text", "World")

        viewModel.append(first)
        viewModel.append(first)
        viewModel.append(second)

        assertEquals(2, viewModel.state.value.messages.size)

        val edited = JSONObject().put("_id", "message-1").put("text", "Edited")
        viewModel.update(edited)
        assertEquals("Edited", viewModel.state.value.messages.first().optString("text"))

        viewModel.remove("message-2")
        assertEquals(listOf("message-1"), viewModel.state.value.messages.map { it.optString("_id") })

        viewModel.clear()
        assertEquals(emptyList<JSONObject>(), viewModel.state.value.messages)
        assertNull(viewModel.state.value.receiver)
    }

    @Test
    fun changingReceiverClearsPreviousConversationImmediately() {
        val viewModel = NativeConversationViewModel()
        viewModel.append(JSONObject().put("_id", "old-message"))
        viewModel.load(receiver = "amina", token = "")

        assertEquals(emptyList<JSONObject>(), viewModel.state.value.messages)
        assertEquals("amina", viewModel.state.value.receiver)
    }
}
