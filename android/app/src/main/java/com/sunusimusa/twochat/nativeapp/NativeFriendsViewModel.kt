package com.sunusimusa.twochat.nativeapp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal data class NativeFriendsUiState(
    val friends: List<JSONObject> = emptyList(), val requests: List<JSONObject> = emptyList(),
    val loading: Boolean = false, val busy: Boolean = false, val message: String = "", val error: String = ""
)

internal class NativeFriendsViewModel : ViewModel() {
    private val mutableState = MutableStateFlow(NativeFriendsUiState())
    val state = mutableState.asStateFlow()
    private var generation = 0L

    fun load(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) return
        val request = ++generation
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch {
            try {
                val results = withContext(Dispatchers.IO) {
                    NativeAuthApi.getFriends(username, token) to NativeAuthApi.getFriendRequests(username, token)
                }
                if (request != generation) return@launch
                val (friends, requests) = results
                mutableState.value = mutableState.value.copy(
                    friends = if (friends.success) friends.statuses else mutableState.value.friends,
                    requests = if (requests.success) requests.statuses else mutableState.value.requests,
                    loading = false,
                    error = listOf(friends, requests).filterNot { it.success }.joinToString(" ") { it.message }
                )
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) {
                if (request == generation) mutableState.value = mutableState.value.copy(loading = false, error = error.message ?: "Unable to load friends.")
            }
        }
    }

    fun send(receiver: String, token: String, username: String) = action(token, username) { NativeAuthApi.sendFriendRequest(receiver, token) }
    fun toggleFollow(target: String, token: String, username: String) = action(token, username) { NativeAuthApi.toggleFollow(target, token) }
    fun accept(id: String, token: String, username: String) = action(token, username) { NativeAuthApi.acceptFriendRequest(id, token) }
    fun reject(id: String, token: String, username: String) = action(token, username) { NativeAuthApi.rejectFriendRequest(id, token) }

    private fun action(token: String, username: String, call: suspend () -> NativeActionResult) {
        if (mutableState.value.busy) return
        mutableState.value = mutableState.value.copy(busy = true, message = "", error = "")
        viewModelScope.launch {
            val result = try { withContext(Dispatchers.IO) { call() } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Friend action failed.", false, -1) }
            mutableState.value = mutableState.value.copy(
                busy = false, message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(username, token)
        }
    }

    fun clear() { generation++; mutableState.value = NativeFriendsUiState() }
}
