package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeFeedViewModelTest {
    @Test
    fun allowsUpToFiveImagesWithinTheNativeUploadBudget() {
        val files = (1..5).map {
            NativePostUploadFile(byteArrayOf(1, 2, 3), "image/jpeg", "photo-$it.jpg")
        }
        assertEquals(null, NativePostUploadPolicy.validate(files))
    }

    @Test
    fun rejectsMoreThanFiveFiles() {
        val files = (1..6).map {
            NativePostUploadFile(byteArrayOf(1), "image/png", "photo-$it.png")
        }
        assertEquals("Choose up to 5 photos, or one video.", NativePostUploadPolicy.validate(files))
    }

    @Test
    fun rejectsVideoMixedWithPhotos() {
        val files = listOf(
            NativePostUploadFile(byteArrayOf(1), "video/mp4", "clip.mp4"),
            NativePostUploadFile(byteArrayOf(1), "image/jpeg", "photo.jpg")
        )
        assertEquals("A video must be uploaded by itself.", NativePostUploadPolicy.validate(files))
    }

    @Test
    fun rejectsUnsupportedMediaTypes() {
        val files = listOf(NativePostUploadFile(byteArrayOf(1), "application/pdf", "document.pdf"))
        assertEquals("Only image and video files are allowed.", NativePostUploadPolicy.validate(files))
    }

    @Test
    fun rejectsEmptyFiles() {
        val files = listOf(NativePostUploadFile(byteArrayOf(), "image/jpeg", "empty.jpg"))
        assertEquals("A selected file is empty.", NativePostUploadPolicy.validate(files))
    }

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
