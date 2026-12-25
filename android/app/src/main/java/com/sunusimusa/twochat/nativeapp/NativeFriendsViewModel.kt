package com.sunusimusa.twochat.nativeapp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal data class NativeFriendsUiState(
    val friends: List<JSONObject> = emptyList(), val requests: List<JSONObject> = emptyList(),
    val loading: Boolean = false, val busy: Boolean = false, val message: String = "", val error: String = "",
    val searchResults: List<JSONObject> = emptyList(), val blocked: List<JSONObject> = emptyList(), val searching: Boolean = false,
    val followers: List<String> = emptyList(), val following: List<String> = emptyList()
)

internal class NativeFriendsViewModel : ViewModel() {
    private val mutableState = MutableStateFlow(NativeFriendsUiState())
    val state = mutableState.asStateFlow()
    private var generation = 0L
    private var searchGeneration = 0L
    private var searchJob: Job? = null

    fun load(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) return
        val request = ++generation
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            try {
                val results = withContext(Dispatchers.IO) {
                    Triple(NativeAuthApi.getFriends(username, token), NativeAuthApi.getFriendRequests(username, token), NativeAuthApi.getMyProfile(username, token))
                }
                if (request != generation) return@launch
                val (friends, requests, profile) = results
                mutableState.value = mutableState.value.copy(
                    friends = if (friends.success) friends.statuses else mutableState.value.friends,
                    requests = if (requests.success) requests.statuses else mutableState.value.requests,
                    followers = if (profile.success) profile.user?.optJSONArray("followers")?.let { a -> (0 until a.length()).mapNotNull { a.optString(it).takeIf(String::isNotBlank) } } ?: emptyList() else mutableState.value.followers,
                    following = if (profile.success) profile.user?.optJSONArray("following")?.let { a -> (0 until a.length()).mapNotNull { a.optString(it).takeIf(String::isNotBlank) } } ?: emptyList() else mutableState.value.following,
                    loading = false,
                    error = listOf(friends, requests).filterNot { it.success }.joinToString(" ") { it.message } + if (!profile.success) " ${profile.message}" else ""
                )
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) {
                if (request == generation) mutableState.value = mutableState.value.copy(loading = false, error = error.message ?: "Unable to load friends.")
            }
        }
    }

    fun search(keyword: String, token: String) {
        val query = keyword.trim()
        if (query.length < 2 || token.isBlank()) {
            searchGeneration++
            searchJob?.cancel()
            searchJob = null
            mutableState.value = mutableState.value.copy(searching = false, searchResults = emptyList())
            return
        }
        val request = ++searchGeneration
        searchJob?.cancel()
        mutableState.value = mutableState.value.copy(searching = true, error = "")
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.searchPeople(query, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeStatusFeedResult(emptyList(), error.message ?: "Unable to search people.", false, -1)
            }
            if (request != searchGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                searching = false,
                searchResults = if (result.success) result.statuses else emptyList(),
                error = if (result.success) "" else result.message
            )
        }
    }

    fun loadBlocked(token: String) {
        if (token.isBlank()) return
        val request = generation
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try { withContext(Dispatchers.IO) { NativeAuthApi.getBlockedPeople(token) } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeStatusFeedResult(emptyList(), error.message ?: "Unable to load blocked users.", false, -1) }
            if (request != generation) return@launch
            mutableState.value = mutableState.value.copy(
                blocked = if (result.success) result.statuses else mutableState.value.blocked,
                error = if (result.success) "" else result.message
            )
        }
    }

    fun unblock(userId: String, token: String) {
        if (userId.isBlank() || token.isBlank() || mutableState.value.busy) return
        val request = generation
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try { withContext(Dispatchers.IO) { NativeAuthApi.unblockPerson(userId, token) } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Unable to unblock this user.", false, -1) }
            if (request != generation) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) loadBlocked(token)
        }
    }

    fun send(receiver: String, token: String, username: String) = action(token, username) { NativeAuthApi.sendFriendRequest(receiver, token) }
    fun toggleFollow(target: String, token: String, username: String) = action(token, username) { NativeAuthApi.toggleFollow(target, token) }
    fun accept(id: String, token: String, username: String) = action(token, username) { NativeAuthApi.acceptFriendRequest(id, token) }
    fun reject(id: String, token: String, username: String) = action(token, username) { NativeAuthApi.rejectFriendRequest(id, token) }

    private fun action(token: String, username: String, call: suspend () -> NativeActionResult) {
        if (token.isBlank() || username.isBlank() || mutableState.value.busy) return
        val request = generation
        mutableState.value = mutableState.value.copy(busy = true, message = "", error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try { withContext(Dispatchers.IO) { call() } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Friend action failed.", false, -1) }
            if (request != generation) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false, message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(username, token)
        }
    }

    fun clear() { generation++; searchGeneration++; searchJob?.cancel(); searchJob = null; mutableState.value = NativeFriendsUiState() }
}
