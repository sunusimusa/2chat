package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class NativeChatListViewModelTest {
    @Test
    fun startsWithAnEmptyIdleState() {
        val viewModel = NativeChatListViewModel()

        assertEquals(emptyList<org.json.JSONObject>(), viewModel.state.value.chats)
        assertEquals(0, viewModel.state.value.unreadPeople)
        assertFalse(viewModel.state.value.loading)
        assertEquals("", viewModel.state.value.error)
    }

    @Test
    fun rejectsLoadWhenSessionIsMissing() {
        val viewModel = NativeChatListViewModel()

        viewModel.load(username = "", token = "")

        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view your chats.", viewModel.state.value.error)
    }
}
