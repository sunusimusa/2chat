package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class NativeGroupListViewModelTest {
    @Test
    fun startsWithAnEmptyIdleState() {
        val viewModel = NativeGroupListViewModel()

        assertEquals(emptyList<org.json.JSONObject>(), viewModel.state.value.groups)
        assertFalse(viewModel.state.value.loading)
        assertEquals("", viewModel.state.value.error)
    }

    @Test
    fun rejectsLoadWhenSessionIsMissing() {
        val viewModel = NativeGroupListViewModel()

        viewModel.load(token = "")

        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view your groups.", viewModel.state.value.error)
    }
}
