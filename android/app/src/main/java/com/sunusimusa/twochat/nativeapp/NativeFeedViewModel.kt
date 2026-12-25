package com.sunusimusa.twochat.nativeapp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal object NativePostUploadPolicy {
    fun validate(files: List<NativePostUploadFile>): String? {
        if (files.size > 5) return "Choose up to 5 photos, or one video."
        if (files.any { it.bytes.isEmpty() }) return "A selected file is empty."
        if (files.any { !it.mimeType.startsWith("image/") && !it.mimeType.startsWith("video/") }) {
            return "Only image and video files are allowed."
        }
        if (files.any { it.mimeType.startsWith("video/") } && files.size != 1) {
            return "A video must be uploaded by itself."
        }
        if (files.sumOf { it.bytes.size.toLong() } > 50L * 1024 * 1024) {
            return "Selected post media must total 50 MB or less."
        }
        return null
    }
}

internal data class NativeFeedUiState(
    val posts: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val error: String = "",
    val actionMessage: String = "",
    val busyPostIds: Set<String> = emptySet(),
    val publishing: Boolean = false
)

internal class NativeFeedViewModel(
    private val repository: NativeFeedRepository = NativeFeedRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeFeedUiState())
    val state: StateFlow<NativeFeedUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L
    private var sessionGeneration = 0L

    fun load(token: String) {
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = NativeFeedUiState(error = "Sign in to view posts.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativePostFeedResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration) return@launch
            mutableState.value = if (result.success) {
                NativeFeedUiState(posts = result.posts, actionMessage = mutableState.value.actionMessage)
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun createTextPost(text: String, token: String) = createPost(text, emptyList(), token)

    fun createPost(text: String, files: List<NativePostUploadFile>, token: String) {
        val cleanText = text.trim()
        if ((cleanText.isBlank() && files.isEmpty()) || token.isBlank() || mutableState.value.publishing) return
        val validationError = NativePostUploadPolicy.validate(files)
        if (validationError != null) {
            mutableState.value = mutableState.value.copy(publishing = false, actionMessage = validationError)
            return
        }
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(publishing = true, actionMessage = "", error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.createPost(cleanText, files, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativePostFeedResult(emptyList(), error.message ?: "Could not publish this post.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                publishing = false,
                actionMessage = if (result.success) "Post published." else result.message
            )
            if (result.success) load(token)
        }
    }

    fun reportPublishError(message: String) {
        mutableState.value = mutableState.value.copy(publishing = false, actionMessage = message)
    }

    fun like(postId: String, token: String) = runPostAction(postId, token) { repository.like(postId, token) }

    fun comment(postId: String, text: String, token: String) {
        if (text.isBlank()) return
        runPostAction(postId, token) { repository.comment(postId, text.trim(), token) }
    }

    private fun runPostAction(postId: String, token: String, action: () -> NativeActionResult) {
        if (postId.isBlank() || token.isBlank() || postId in mutableState.value.busyPostIds) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(
            busyPostIds = mutableState.value.busyPostIds + postId,
            actionMessage = ""
        )
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { action() }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not complete this action.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busyPostIds = mutableState.value.busyPostIds - postId,
                actionMessage = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun clear() {
        sessionGeneration++
        requestGeneration++
        mutableState.value = NativeFeedUiState()
    }
}

internal class NativeFeedRepository {
    fun load(token: String) = NativeAuthApi.getPosts(token)
    fun createPost(text: String, files: List<NativePostUploadFile>, token: String) = NativeAuthApi.createPost(text, files, token)
    fun like(postId: String, token: String) = NativeAuthApi.likePost(postId, token)
    fun comment(postId: String, text: String, token: String) = NativeAuthApi.commentPost(postId, text, token)
}
