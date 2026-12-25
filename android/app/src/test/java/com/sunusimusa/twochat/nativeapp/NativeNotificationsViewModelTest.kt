package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeNotificationsViewModelTest {
    @Test
    fun startsWithAnEmptyIdleState() {
        val viewModel = NativeNotificationsViewModel()

        assertTrue(viewModel.state.value.items.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertNull(viewModel.state.value.error)
    }

    @Test
    fun rejectsMissingCredentialsWithoutStartingANetworkRequest() {
        val viewModel = NativeNotificationsViewModel()

        viewModel.load(username = "", token = "")

        assertFalse(viewModel.state.value.loading)
        assertEqualsMessage("Sign in to view notifications.", viewModel.state.value.error)
    }

    private fun assertEqualsMessage(expected: String, actual: String?) {
        org.junit.Assert.assertEquals(expected, actual)
    }
    @Test
    fun clearResetsAccountScopedNotificationState() {
        val viewModel = NativeNotificationsViewModel()

        viewModel.clear()

        assertTrue(viewModel.state.value.items.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertNull(viewModel.state.value.error)
    }

}
