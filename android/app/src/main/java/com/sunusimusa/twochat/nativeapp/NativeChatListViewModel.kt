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

internal data class NativeChatListUiState(
    val chats: List<JSONObject> = emptyList(),
    val unreadPeople: Int = 0,
    val loading: Boolean = false,
    val error: String = ""
)

/** Owns chat-list retrieval and stale-request protection across Activity recreation. */
internal class NativeChatListViewModel(
    private val repository: NativeChatListRepository = NativeChatListRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeChatListUiState())
    val state: StateFlow<NativeChatListUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L

    fun load(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) {
            requestGeneration++
            mutableState.value = NativeChatListUiState(error = "Sign in to view your chats.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(username, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeChatListResult(emptyList(), 0, "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration) return@launch
            mutableState.value = if (result.success) {
                NativeChatListUiState(chats = result.chats, unreadPeople = result.unreadPeople)
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun clear() {
        requestGeneration++
        mutableState.value = NativeChatListUiState()
    }
}

internal class NativeChatListRepository {
    fun load(username: String, token: String): NativeChatListResult =
        NativeAuthApi.getChats(username, token)
}
