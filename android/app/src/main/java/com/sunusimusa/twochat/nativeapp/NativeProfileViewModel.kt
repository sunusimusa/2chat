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

internal data class NativeProfileUiState(
    val profile: JSONObject? = null,
    val refreshing: Boolean = false,
    val error: String = "",
    val saving: Boolean = false,
    val saveMessage: String = "",
    val imageUploading: Boolean = false,
    val imageMessage: String = ""
)

internal class NativeProfileViewModel(
    private val repository: NativeProfileRepository = NativeProfileRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativeProfileUiState())
    val state: StateFlow<NativeProfileUiState> = mutableState.asStateFlow()
    private var loadGeneration = 0L
    private var saveGeneration = 0L
    private var uploadGeneration = 0L

    fun load(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) return
        val generation = ++loadGeneration
        mutableState.value = mutableState.value.copy(refreshing = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(username, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeProfileResult(null, "Could not connect to 2Chat. Check your connection.", false, -1)
            }
            if (generation != loadGeneration) return@launch
            mutableState.value = if (result.success && result.user != null) {
                mutableState.value.copy(profile = result.user, refreshing = false, error = "")
            } else {
                mutableState.value.copy(refreshing = false, error = result.message)
            }
        }
    }

    fun save(username: String, bio: String, token: String, onSuccess: () -> Unit = {}) {
        if (token.isBlank()) {
            mutableState.value = mutableState.value.copy(saveMessage = "Your session expired. Please sign in again.")
            return
        }
        val generation = ++saveGeneration
        mutableState.value = mutableState.value.copy(saving = true, saveMessage = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.update(username, bio, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                NativeActionResult("Could not update your profile. Check your connection.", false, -1)
            }
            if (generation != saveGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                saving = false,
                saveMessage = if (result.success) "Profile updated successfully." else result.message
            )
            if (result.success) onSuccess()
        }
    }

    fun uploadImage(isCover: Boolean, bytes: ByteArray, mimeType: String, fileName: String, token: String, onSuccess: () -> Unit = {}) {
        if (token.isBlank()) {
            mutableState.value = mutableState.value.copy(imageMessage = "Your session expired. Please sign in again.")
            return
        }
        val generation = ++uploadGeneration
        mutableState.value = mutableState.value.copy(imageUploading = true, imageMessage = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.uploadImage(isCover, bytes, mimeType, fileName, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Profile image upload failed.", false, -1)
            }
            if (generation != uploadGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                imageUploading = false,
                imageMessage = if (result.success) "Profile image updated successfully." else result.message
            )
            if (result.success) onSuccess()
        }
    }

    fun reportImageError(message: String) {
        mutableState.value = mutableState.value.copy(imageUploading = false, imageMessage = message)
    }

    fun cancelPendingWork() {
        loadGeneration++
        saveGeneration++
        uploadGeneration++
        mutableState.value = NativeProfileUiState()
    }
}

internal class NativeProfileRepository {
    fun load(username: String, token: String): NativeProfileResult =
        NativeAuthApi.getMyProfile(username, token)

    fun update(username: String, bio: String, token: String): NativeActionResult =
        NativeAuthApi.updateMyProfile(username, bio, token)

    fun uploadImage(isCover: Boolean, bytes: ByteArray, mimeType: String, fileName: String, token: String): NativeActionResult =
        NativeAuthApi.uploadProfileImage(isCover, bytes, mimeType, fileName, token)
}
