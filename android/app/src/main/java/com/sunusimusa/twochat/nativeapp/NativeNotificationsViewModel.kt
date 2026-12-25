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

internal data class NativeNotificationsUiState(
    val items: List<JSONObject> = emptyList(),
    val loading: Boolean = false,
    val error: String? = null
)

/** Owns notification loading and state independently from the Activity lifecycle. */
internal class NativeNotificationsViewModel(
    private val repository: NativeNotificationsRepository = NativeNotificationsRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeNotificationsUiState())
    val state: StateFlow<NativeNotificationsUiState> = mutableState.asStateFlow()

    private var requestGeneration = 0L

    fun load(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) {
            requestGeneration++
            mutableState.value = NativeNotificationsUiState(error = "Sign in to view notifications.")
            return
        }
        val generation = ++requestGeneration
        mutableState.value = mutableState.value.copy(loading = true, error = null)
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(username, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeNotificationResult(emptyList(), "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != requestGeneration) return@launch
            mutableState.value = if (result.success) {
                NativeNotificationsUiState(items = result.notifications)
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun markRead(notificationId: String, token: String) {
        if (notificationId.isBlank() || token.isBlank()) return
        val generation = requestGeneration
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.markNotificationRead(notificationId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeActionResult("Could not update this notification. Check your connection.", false, -1)
            }
            if (generation != requestGeneration) return@launch
            if (result.success) {
                mutableState.value = mutableState.value.copy(items = mutableState.value.items.map { item ->
                    if (item.optString("_id") == notificationId) JSONObject(item.toString()).put("read", true) else item
                }, error = null)
            } else {
                mutableState.value = mutableState.value.copy(error = result.message)
            }
        }
    }

    fun cancelPendingLoad() {
        requestGeneration++
        mutableState.value = mutableState.value.copy(loading = false)
    }

    /** Removes account-scoped notification data when the authenticated session ends. */
    fun clear() {
        requestGeneration++
        mutableState.value = NativeNotificationsUiState()
    }
}

internal class NativeNotificationsRepository {
    fun load(username: String, token: String): NativeNotificationResult =
        NativeAuthApi.getNotifications(username, token)
}
