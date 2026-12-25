package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class NativeProfileViewModelTest {
    @Test
    fun startsWithAnEmptyIdleState() {
        val viewModel = NativeProfileViewModel()

        assertNull(viewModel.state.value.profile)
        assertFalse(viewModel.state.value.refreshing)
        assertFalse(viewModel.state.value.saving)
        assertFalse(viewModel.state.value.imageUploading)
    }

    @Test
    fun rejectsProfileSaveWhenSessionTokenIsMissing() {
        val viewModel = NativeProfileViewModel()

        viewModel.save(username = "sunusi", bio = "Bio", token = "")

        assertFalse(viewModel.state.value.saving)
        assertEquals("Your session expired. Please sign in again.", viewModel.state.value.saveMessage)
    }
}
