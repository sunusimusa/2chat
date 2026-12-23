package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeFeedViewModelTest {
    @Test
    fun startsWithAnEmptyIdleFeed() {
        val viewModel = NativeFeedViewModel()
        assertTrue(viewModel.state.value.posts.isEmpty())
        assertFalse(viewModel.state.value.loading)
        assertTrue(viewModel.state.value.error.isEmpty())
    }

    @Test
    fun rejectsMissingCredentialsWithoutStartingALoad() {
        val viewModel = NativeFeedViewModel()
        viewModel.load("")
        assertFalse(viewModel.state.value.loading)
        assertEquals("Sign in to view posts.", viewModel.state.value.error)
    }
}
