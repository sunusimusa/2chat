package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeStatusViewModelTest {
    @Test
    fun startsWithAnEmptyIdleState() {
        val viewModel = NativeStatusViewModel()

        assertTrue(viewModel.state.value.statuses.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertFalse(viewModel.state.value.publishing)
        assertEquals("", viewModel.state.value.error)
    }

    @Test
    fun clearResetsAccountScopedStoryState() {
        val viewModel = NativeStatusViewModel()

        viewModel.clear()

        assertTrue(viewModel.state.value.statuses.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertFalse(viewModel.state.value.publishing)
        assertEquals("", viewModel.state.value.message)
        assertEquals("", viewModel.state.value.error)
    }

    @Test
    fun missingCredentialsInvalidatePendingLoads() {
        val viewModel = NativeStatusViewModel()

        viewModel.load("")

        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view Stories.", viewModel.state.value.error)
    }

    @Test
    fun mediaPreparationFailureIsShownWithoutStartingPublish() {
        val viewModel = NativeStatusViewModel()

        viewModel.reportError("Selected media is too large.")

        assertFalse(viewModel.state.value.publishing)
        assertEquals("Selected media is too large.", viewModel.state.value.error)
        assertEquals("", viewModel.state.value.message)
    }
}
