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

internal data class NativeConversationUiState(
    val receiver: String? = null,
    val messages: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val error: String = "",
    val hasMore: Boolean = false,
    val cursor: String? = null
)

/** Owns private-conversation history, pagination, and stale-request protection. */
internal class NativeConversationViewModel(
    private val repository: NativeConversationRepository = NativeConversationRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeConversationUiState())
    val state: StateFlow<NativeConversationUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L

    fun load(receiver: String, token: String, before: String? = null) {
        if (receiver.isBlank()) {
            mutableState.value = mutableState.value.copy(loading = false, error = "Choose a conversation first.")
            return
        }
        if (mutableState.value.receiver != receiver) {
            requestGeneration++
            mutableState.value = NativeConversationUiState(receiver = receiver)
        }
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = mutableState.value.copy(loading = false, error = "Sign in to view this conversation.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(receiver, token, before) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeMessagesResult(emptyList(), false, null, "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration || mutableState.value.receiver != receiver) return@launch
            val current = mutableState.value
            if (result.success) {
                // The endpoint marks all incoming messages as seen, including older loaded pages.
                val previouslyLoaded = current.messages.map { markSeen(it, receiver) }
                val incoming = result.messages.map { markSeen(it, receiver) }
                val combined = if (before == null) incoming else incoming + previouslyLoaded
                mutableState.value = NativeConversationUiState(
                    receiver = receiver,
                    messages = combined.distinctBy { it.optString("_id") },
                    hasMore = result.hasMore,
                    cursor = result.nextCursor
                )
            } else {
                mutableState.value = current.copy(loading = false, error = result.message)
            }
        }
    }

    fun append(message: JSONObject) {
        val id = message.optString("_id")
        val current = mutableState.value
        if (id.isNotBlank() && current.messages.any { it.optString("_id") == id }) return
        mutableState.value = current.copy(messages = current.messages + message)
    }

    fun update(message: JSONObject) {
        val id = message.optString("_id")
        if (id.isBlank()) return
        mutableState.value = mutableState.value.copy(
            messages = mutableState.value.messages.map { if (it.optString("_id") == id) message else it }
        )
    }

    fun remove(messageId: String) {
        mutableState.value = mutableState.value.copy(
            messages = mutableState.value.messages.filterNot { it.optString("_id") == messageId }
        )
    }

    fun reportError(message: String) {
        mutableState.value = mutableState.value.copy(error = message)
    }

    fun clear() {
        requestGeneration++
        mutableState.value = NativeConversationUiState()
    }

    private fun markSeen(message: JSONObject, receiver: String): JSONObject =
        if (message.optString("sender") == receiver) {
            runCatching { JSONObject(message.toString()).put("seen", true) }.getOrDefault(message)
        } else message
}

internal class NativeConversationRepository {
    fun load(receiver: String, token: String, before: String?): NativeMessagesResult =
        NativeAuthApi.getMessages(receiver, token, 30, before)
}
