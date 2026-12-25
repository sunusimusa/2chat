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
import java.io.InputStream

internal data class NativeShortsUiState(
    val videos: List<JSONObject> = emptyList(),
    val savedVideoIds: Set<String> = emptySet(),
    val loading: Boolean = false,
    val error: String = ""
)

/** Owns Shorts feed loading and protects the UI from stale responses. */
internal class NativeShortsViewModel(
    private val repository: NativeShortsRepository = NativeShortsRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeShortsUiState())
    val state: StateFlow<NativeShortsUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L
    private var sessionGeneration = 0L

    fun load(token: String) {
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = mutableState.value.copy(loading = false, error = "Sign in to view Shorts.")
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
                NativeShortsLoadResult(
                    NativeShortFeedResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1),
                    emptySet()
                )
            }
            if (generation != requestGeneration) return@launch
            mutableState.value = if (result.feed.success) {
                NativeShortsUiState(videos = result.feed.videos, savedVideoIds = result.savedVideoIds)
            } else {
                mutableState.value.copy(loading = false, error = result.feed.message)
            }
        }
    }

    fun openFromExplore(video: JSONObject) {
        val id = video.optString("_id")
        if (id.isBlank()) return
        val current = mutableState.value
        val withoutSelected = current.videos.filterNot { it.optString("_id") == id }
        mutableState.value = current.copy(videos = listOf(video) + withoutSelected, error = "")
    }

    fun prepend(video: JSONObject) {
        val id = video.optString("_id")
        val current = mutableState.value
        if (!NativeShortsFeedPolicy.shouldPrepend(current.videos.map { it.optString("_id") }, id)) return
        mutableState.value = current.copy(videos = listOf(video) + current.videos, error = "")
    }

    fun upload(
        input: InputStream,
        mimeType: String,
        fileName: String,
        caption: String,
        hashtags: String,
        token: String,
        onResult: (NativeShortUploadResult) -> Unit
    ) {
        val generation = sessionGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) {
                    input.use { repository.upload(it, mimeType, fileName, caption, hashtags, token) }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeShortUploadResult(null, error.message ?: "Could not upload this Short.", false, -1)
            }
            if (generation != sessionGeneration) return@launch
            if (result.success && result.video != null) prepend(result.video)
            onResult(result)
        }
    }

    fun view(videoId: String, token: String) {
        if (videoId.isBlank() || token.isBlank()) return
        val session = sessionGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext() + Dispatchers.IO) {
            if (session != sessionGeneration) return@launch
            try {
                repository.view(videoId, token)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // Viewing is best-effort; a failed view counter must not interrupt playback.
            }
        }
    }

    fun like(videoId: String, token: String, onResult: (NativeActionResult) -> Unit) =
        performAction({ repository.like(videoId, token) }, onResult)

    fun comment(videoId: String, text: String, token: String, onResult: (NativeActionResult) -> Unit) =
        performAction({ repository.comment(videoId, text, token) }, onResult)

    fun save(videoId: String, token: String, onResult: (NativeActionResult) -> Unit) =
        performAction({ repository.save(videoId, token) }, onResult)

    fun share(videoId: String, token: String) {
        if (videoId.isBlank() || token.isBlank()) return
        val session = sessionGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext() + Dispatchers.IO) {
            if (session != sessionGeneration) return@launch
            try {
                repository.share(videoId, token)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // Sharing the system intent remains available if analytics cannot be recorded.
            }
        }
    }

    fun followCreator(username: String, token: String, onResult: (NativeActionResult) -> Unit) =
        performAction({ repository.followCreator(username, token) }, onResult)

    private fun performAction(
        action: () -> NativeActionResult,
        onResult: (NativeActionResult) -> Unit
    ) {
        val generation = sessionGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { action() }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not complete this action.", false, -1)
            }
            if (generation != sessionGeneration) return@launch
            onResult(result)
        }
    }

    fun clear() {
        sessionGeneration++
        requestGeneration++
        mutableState.value = NativeShortsUiState()
    }
}

internal data class NativeShortsLoadResult(
    val feed: NativeShortFeedResult,
    val savedVideoIds: Set<String>
)

internal class NativeShortsRepository {
    fun load(token: String): NativeShortsLoadResult = NativeShortsLoadResult(
        feed = NativeAuthApi.getShorts(token),
        savedVideoIds = NativeAuthApi.getSavedShortIds(token)
    )

    fun upload(input: InputStream, mimeType: String, fileName: String, caption: String, hashtags: String, token: String) =
        NativeAuthApi.uploadShortVideo(input, mimeType, fileName, caption, hashtags, token)

    fun view(videoId: String, token: String) = NativeAuthApi.viewShort(videoId, token)
    fun like(videoId: String, token: String) = NativeAuthApi.likeShort(videoId, token)
    fun comment(videoId: String, text: String, token: String) = NativeAuthApi.commentShort(videoId, text, token)
    fun save(videoId: String, token: String) = NativeAuthApi.saveShort(videoId, token)
    fun share(videoId: String, token: String) = NativeAuthApi.shareShort(videoId, token)
    fun followCreator(username: String, token: String) = NativeAuthApi.followShortCreator(username, token)
}
