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

internal data class NativeGroupConversationUiState(
    val groupId: String? = null,
    val messages: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val hasMore: Boolean = false,
    val cursor: String? = null,
    val loadingOlder: Boolean = false,
    val error: String = ""
)

/** Owns group conversation history and cursor pagination; sending/media remain in the Activity for now. */
internal class NativeGroupConversationViewModel(
    private val repository: NativeGroupConversationRepository = NativeGroupConversationRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeGroupConversationUiState())
    val state: StateFlow<NativeGroupConversationUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L

    fun load(groupId: String, token: String) {
        if (groupId.isBlank()) {
            mutableState.value = mutableState.value.copy(loading = false, error = "Choose a group first.")
            return
        }
        if (mutableState.value.groupId != groupId) {
            requestGeneration++
            mutableState.value = NativeGroupConversationUiState(groupId = groupId)
        }
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = mutableState.value.copy(loading = false, error = "Sign in to view this group.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(groupId, token, null) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeMessagesResult(emptyList(), false, null, "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration || mutableState.value.groupId != groupId) return@launch
            mutableState.value = if (result.success) {
                NativeGroupConversationUiState(
                    groupId = groupId,
                    messages = result.messages.distinctBy { it.optString("_id") },
                    hasMore = result.hasMore,
                    cursor = result.nextCursor
                )
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun loadOlder(groupId: String, token: String) {
        val current = mutableState.value
        val cursor = current.cursor
        if (groupId.isBlank() || token.isBlank() || current.groupId != groupId ||
            cursor.isNullOrBlank() || !current.hasMore || current.loadingOlder || current.loading
        ) return
        val generation = requestGeneration
        mutableState.value = current.copy(loadingOlder = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(groupId, token, cursor) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeMessagesResult(emptyList(), false, null, "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration || mutableState.value.groupId != groupId) return@launch
            val latest = mutableState.value
            if (result.success) {
                val merged = result.messages + latest.messages
                mutableState.value = latest.copy(
                    messages = merged.distinctBy { it.optString("_id") },
                    hasMore = result.hasMore,
                    cursor = result.nextCursor,
                    loadingOlder = false
                )
            } else {
                mutableState.value = latest.copy(loadingOlder = false, error = result.message)
            }
        }
    }

    fun append(message: JSONObject) {
        val id = message.optString("_id")
        val current = mutableState.value
        if (id.isNotBlank() && current.messages.any { it.optString("_id") == id }) return
        mutableState.value = current.copy(messages = current.messages + message)
    }

    fun reportError(message: String) {
        mutableState.value = mutableState.value.copy(error = message)
    }

    fun clear() {
        requestGeneration++
        mutableState.value = NativeGroupConversationUiState()
    }
}

internal class NativeGroupConversationRepository {
    fun load(groupId: String, token: String, before: String?): NativeMessagesResult =
        NativeAuthApi.getGroupMessages(groupId, token, before)
}
