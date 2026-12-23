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

    fun load(token: String) {
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = mutableState.value.copy(loading = false, error = "Sign in to view Shorts.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch {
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

    fun prepend(video: JSONObject) {
        val id = video.optString("_id")
        val current = mutableState.value
        if (id.isBlank() || current.videos.any { it.optString("_id") == id }) return
        mutableState.value = current.copy(videos = listOf(video) + current.videos, error = "")
    }

    fun clear() {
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
}
