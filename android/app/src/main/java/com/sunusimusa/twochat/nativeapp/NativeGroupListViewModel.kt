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

internal data class NativeGroupListUiState(
    val groups: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val error: String = ""
)

/** Owns group-list retrieval and stale-request protection across Activity recreation. */
internal class NativeGroupListViewModel(
    private val repository: NativeGroupListRepository = NativeGroupListRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeGroupListUiState())
    val state: StateFlow<NativeGroupListUiState> = mutableState.asStateFlow()
    private var requestGeneration = 0L

    fun load(token: String) {
        if (token.isBlank()) {
            requestGeneration++
            mutableState.value = NativeGroupListUiState(error = "Sign in to view your groups.")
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
                NativeGroupListResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration) return@launch
            mutableState.value = if (result.success) {
                NativeGroupListUiState(groups = result.groups)
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun clear() {
        requestGeneration++
        mutableState.value = NativeGroupListUiState()
    }
}

internal class NativeGroupListRepository {
    fun load(token: String): NativeGroupListResult = NativeAuthApi.getMyGroups(token)
}
