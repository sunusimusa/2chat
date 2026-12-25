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

internal data class NativeStatusUiState(
    val statuses: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val publishing: Boolean = false,
    val message: String = "",
    val error: String = ""
)

internal class NativeStatusViewModel : ViewModel() {
    private val mutableState = MutableStateFlow(NativeStatusUiState())
    val state: StateFlow<NativeStatusUiState> = mutableState.asStateFlow()
    private var generation = 0L
    private var sessionGeneration = 0L

    fun load(token: String) {
        if (token.isBlank()) {
            generation++
            mutableState.value = NativeStatusUiState(error = "Sign in to view Stories.")
            return
        }
        val request = ++generation
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getStatuses(token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeStatusFeedResult(emptyList(), error.message ?: "Could not load statuses.", false, -1)
            }
            if (request != generation) return@launch
            mutableState.value = if (result.success) {
                mutableState.value.copy(statuses = result.statuses, loading = false, error = "")
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun publish(media: String, mediaType: String, text: String, background: String, token: String) {
        if (token.isBlank() || mutableState.value.publishing) return
        if (media.isBlank() && text.isBlank()) {
            mutableState.value = mutableState.value.copy(message = "Add text or media first.")
            return
        }
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(publishing = true, message = "", error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.createStatus(media, mediaType, text, background, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not publish status.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                publishing = false,
                message = if (result.success) "Status published." else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun reportError(message: String) {
        mutableState.value = mutableState.value.copy(publishing = false, error = message, message = "")
    }

    fun markViewed(statusId: String, token: String) {
        if (statusId.isBlank() || token.isBlank()) return
        val session = sessionGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            try {
                withContext(Dispatchers.IO) { NativeAuthApi.markStatusViewed(statusId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                // A view receipt is best-effort; a failed receipt must not crash the Stories screen.
                if (session == sessionGeneration) {
                    mutableState.value = mutableState.value.copy(
                        error = error.message ?: "Could not update story view."
                    )
                }
            }
        }
    }

    fun clear() {
        generation++
        sessionGeneration++
        mutableState.value = NativeStatusUiState()
    }
}
