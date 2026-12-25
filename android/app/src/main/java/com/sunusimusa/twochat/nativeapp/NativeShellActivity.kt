package com.sunusimusa.twochat.nativeapp

import android.os.Bundle
import android.content.Intent
import android.content.Context
import android.content.BroadcastReceiver
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone
import java.util.concurrent.Executors
import org.json.JSONObject
import com.google.firebase.messaging.FirebaseMessaging

/**
 * Native Compose production shell for 2Chat.
 * The legacy MainActivity remains available as a WebView fallback for flows
 * whose native destinations are not yet implemented or validated.
 */
class NativeShellActivity : ComponentActivity() {
    private val nativeShellViewModel: NativeShellViewModel by viewModels()
    private val nativeNotificationsViewModel: NativeNotificationsViewModel by viewModels()
    private val nativeProfileViewModel: NativeProfileViewModel by viewModels()
    private val nativeChatListViewModel: NativeChatListViewModel by viewModels()
    private val nativeGroupListViewModel: NativeGroupListViewModel by viewModels()
    private val nativeConversationViewModel: NativeConversationViewModel by viewModels()
    private val nativeGroupConversationViewModel: NativeGroupConversationViewModel by viewModels()
    private val nativeShortsViewModel: NativeShortsViewModel by viewModels()
    private val nativeFeedViewModel: NativeFeedViewModel by viewModels()
    private val nativeStatusViewModel: NativeStatusViewModel by viewModels()
    private val nativeFriendsViewModel: NativeFriendsViewModel by viewModels()
    private val nativeExploreViewModel: NativeExploreViewModel by viewModels()
    private val nativePagesViewModel: NativePagesViewModel by viewModels()
    private val networkExecutor = Executors.newSingleThreadExecutor()
    private var requestSessionId: Long = 0L
    private val mainHandler = Handler(Looper.getMainLooper())
    private var sessionToken: String? = null
    private var activeVoiceRecorder: NativeVoiceRecorder? = null
    private var voiceLimitRunnable: Runnable? = null
    private var activeGroupVoiceRecorder: NativeVoiceRecorder? = null
    private var groupVoiceLimitRunnable: Runnable? = null
    private var fcmSyncInProgress = false
    private val pendingFcmToken = NativeFcmTokenQueue()
    private val nativeFcmTokensByAuth = mutableMapOf<String, MutableSet<String>>()
    private var fcmTokenReceiverRegistered = false
    private val fcmTokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == "com.sunusimusa.twochat.FCM_TOKEN_REFRESHED") {
                syncNativeFcmToken(intent.getStringExtra("fcm_token"))
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestSessionId = NativeAuthApi.beginRequestSession()

        val tokenFilter = IntentFilter("com.sunusimusa.twochat.FCM_TOKEN_REFRESHED")
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            registerReceiver(fcmTokenReceiver, tokenFilter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(fcmTokenReceiver, tokenFilter)
        }
        fcmTokenReceiverRegistered = true

        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 4104)
        }

        var signedInUsername by mutableStateOf<String?>(null)
        var signedInProfile by mutableStateOf<JSONObject?>(null)
        var isRestoringSession by mutableStateOf(true)
        var pendingShortVideoUri by mutableStateOf<Uri?>(null)
        var pendingPostMediaUris by mutableStateOf<List<Uri>>(emptyList())
        var pendingStatusMediaUri by mutableStateOf<Uri?>(null)
        var pendingPageImageTarget by mutableStateOf<Pair<String, String>?>(null)
        var isUploadingShort by mutableStateOf(false)
        var shortRequestId = 0L
        var selectedGroup by mutableStateOf<JSONObject?>(null)
        var groupMessageSending by mutableStateOf(false)
        var groupPendingImageUri by mutableStateOf<Uri?>(null)
        var groupPendingImageId by mutableStateOf<String?>(null)
        var isRecordingGroupVoice by mutableStateOf(false)
        var groupVoiceError by mutableStateOf("")
        var pendingGroupVoicePermission by mutableStateOf(false)
        var pendingGroupVoiceGroupId by mutableStateOf<String?>(null)
        lateinit var startGroupVoiceRecording: () -> Unit
        lateinit var stopGroupVoiceRecording: () -> Unit
        var groupConversationRequestId = 0L
        var selectedChatReceiver by mutableStateOf<String?>(null)
        var conversationRequestId = 0L
        var isRecordingVoice by mutableStateOf(false)
        var voiceError by mutableStateOf("")
        var pendingImageReply by mutableStateOf<JSONObject?>(null)
        var pendingVoiceReply by mutableStateOf<JSONObject?>(null)
        var activeVoiceReplyTarget: JSONObject? = null
        lateinit var beginVoiceRecording: (JSONObject?) -> Unit
        lateinit var stopVoiceRecording: (JSONObject?) -> Unit
        val voicePermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (pendingGroupVoicePermission) {
                pendingGroupVoicePermission = false
                val requestedGroupId = pendingGroupVoiceGroupId
                pendingGroupVoiceGroupId = null
                if (granted && !requestedGroupId.isNullOrBlank() &&
                    selectedGroup?.optString("_id") == requestedGroupId
                ) {
                    startGroupVoiceRecording()
                } else if (!granted) {
                    groupVoiceError = "Microphone permission is required to record a group voice message."
                }
            } else if (granted) {
                beginVoiceRecording(pendingVoiceReply.also { pendingVoiceReply = null })
            } else {
                pendingVoiceReply = null
                voiceError = "Microphone permission is required to record a voice message."
            }
        }

        fun loadMyGroups() {
            val token = sessionToken ?: return
            nativeGroupListViewModel.load(token)
        }

        fun refreshNativeProfile() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            nativeProfileViewModel.load(username, token)
        }

        fun loadNativeNotifications() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            nativeNotificationsViewModel.load(username, token)
        }

        fun loadStatuses() {
            val token = sessionToken ?: return
            nativeStatusViewModel.load(token)
        }

        fun loadShorts() {
            val token = sessionToken ?: return
            nativeShortsViewModel.load(token)
        }

        fun loadGroupConversation(groupId: String) {
            val token = sessionToken ?: return
            ++groupConversationRequestId
            nativeGroupConversationViewModel.load(groupId, token)
        }

        fun loadOlderGroupMessages(groupId: String) {
            val token = sessionToken ?: return
            nativeGroupConversationViewModel.loadOlder(groupId, token)
        }

        fun loadChatList() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            nativeChatListViewModel.load(username, token)
        }

        fun uploadProfilePhoto(uri: Uri?, isCover: Boolean) {
            if (uri == null) return
            val token = sessionToken
            if (token.isNullOrBlank() || nativeShellViewModel.destination != NativeTopLevelDestination.Profile) return
            executeNetwork {
                val prepared = runCatching {
                    val mimeType = contentResolver.getType(uri)?.lowercase()
                        ?: throw IllegalStateException("Could not identify this image format.")
                    val extension = when (mimeType) {
                        "image/jpeg" -> "jpg"
                        "image/png" -> "png"
                        "image/webp" -> "webp"
                        else -> throw IllegalArgumentException("Choose a JPEG, PNG or WebP image.")
                    }
                    val bytes = contentResolver.openInputStream(uri)?.use { input ->
                        val output = java.io.ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        var total = 0
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            total += count
                            require(total <= 5 * 1024 * 1024) { "Profile images must be 5 MB or smaller." }
                            output.write(buffer, 0, count)
                        }
                        output.toByteArray()
                    } ?: throw IllegalStateException("Could not read the selected image.")
                    require(bytes.isNotEmpty()) { "The selected image is empty." }
                    Triple(bytes, mimeType, "2chat-profile.$extension")
                }
                mainHandler.post {
                    if (isFinishing || isDestroyed || sessionToken != token ||
                        nativeShellViewModel.destination != NativeTopLevelDestination.Profile
                    ) return@post
                    prepared.onSuccess { (bytes, mimeType, fileName) ->
                        nativeProfileViewModel.uploadImage(isCover, bytes, mimeType, fileName, token) {
                            refreshNativeProfile()
                        }
                    }.onFailure { error ->
                        // Validation failures are surfaced through the same profile image status.
                        nativeProfileViewModel.reportImageError(error.message ?: "Profile image upload failed.")
                    }
                }
            }
        }

        val avatarPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            uploadProfilePhoto(uri, false)
        }

        val coverPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            uploadProfilePhoto(uri, true)
        }

        val pageImagePicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            val target = pendingPageImageTarget
            pendingPageImageTarget = null
            val token = sessionToken
            if (uri == null || target == null || token.isNullOrBlank()) return@registerForActivityResult
            val pageId = target.first
            val field = target.second
            executeNetwork {
                val prepared = runCatching {
                    val mimeType = contentResolver.getType(uri)?.lowercase()
                        ?: throw IllegalStateException("Could not identify this image format.")
                    val extension = when (mimeType) {
                        "image/jpeg" -> "jpg"
                        "image/png" -> "png"
                        "image/webp" -> "webp"
                        else -> throw IllegalArgumentException("Choose a JPEG, PNG or WebP image.")
                    }
                    val bytes = contentResolver.openInputStream(uri)?.use { input ->
                        val output = java.io.ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        var total = 0
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            total += count
                            require(total <= 5 * 1024 * 1024) { "Page images must be 5 MB or smaller." }
                            output.write(buffer, 0, count)
                        }
                        output.toByteArray()
                    } ?: throw IllegalStateException("Could not read the selected image.")
                    require(bytes.isNotEmpty()) { "The selected image is empty." }
                    Triple(bytes, mimeType, "2chat-page-$field.$extension")
                }
                mainHandler.post {
                    if (isFinishing || isDestroyed || sessionToken != token ||
                        nativeShellViewModel.destination != NativeTopLevelDestination.Pages
                    ) return@post
                    prepared.onSuccess { (bytes, mimeType, fileName) ->
                        nativePagesViewModel.uploadImage(pageId, field, bytes, mimeType, fileName, token)
                    }.onFailure { error ->
                        nativePagesViewModel.reportError(error.message ?: "Page image upload failed.")
                    }
                }
            }
        }

        val imagePicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            val reply = pendingImageReply
            pendingImageReply = null
            if (uri != null) {
                val token = sessionToken
                val receiver = selectedChatReceiver
                val conversationAtRequest = conversationRequestId
                if (token.isNullOrBlank() || receiver.isNullOrBlank()) return@registerForActivityResult
                executeNetwork {
                    val uploadResult = runCatching {
                        val mimeType = contentResolver.getType(uri)?.lowercase()
                            ?: throw IllegalStateException("Could not identify this image format.")
                        val extension = when (mimeType) {
                            "image/jpeg" -> "jpg"
                            "image/png" -> "png"
                            "image/webp" -> "webp"
                            "image/gif" -> "gif"
                            else -> throw IllegalArgumentException("Choose a JPEG, PNG, WebP or GIF image.")
                        }
                        val bytes = contentResolver.openInputStream(uri)?.use { input ->
                            val output = java.io.ByteArrayOutputStream()
                            val buffer = ByteArray(8192)
                            var total = 0
                            while (true) {
                                val count = input.read(buffer)
                                if (count < 0) break
                                total += count
                                require(total <= 10 * 1024 * 1024) { "Photo must be 10 MB or smaller." }
                                output.write(buffer, 0, count)
                            }
                            output.toByteArray()
                        } ?: throw IllegalStateException("Could not read the selected photo.")
                        require(bytes.isNotEmpty()) { "The selected photo is empty." }
                        NativeAuthApi.sendImageMessage(receiver, bytes, mimeType, "2chat-photo.$extension", token, reply)
                    }.getOrElse { error ->
                        NativeSendMessageResult(null, error.message ?: "Photo upload failed.", false, -1)
                    }
                    mainHandler.post {
                        if (!isFinishing && !isDestroyed &&
                            selectedChatReceiver == receiver &&
                            conversationRequestId == conversationAtRequest
                        ) {
                            if (uploadResult.success && uploadResult.message != null) {
                                nativeConversationViewModel.append(uploadResult.message)
                                loadChatList()
                            } else {
                                nativeConversationViewModel.reportError(uploadResult.error)
                            }
                        }
                    }
                }
            }
        }

        val shortVideoPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) {
                pendingShortVideoUri = uri
            }
        }

        val postPhotosPicker = registerForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
            if (nativeShellViewModel.destination == NativeTopLevelDestination.Feed) {
                pendingPostMediaUris = uris
            }
        }

        val statusMediaPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && nativeShellViewModel.destination == NativeTopLevelDestination.Stories) {
                pendingStatusMediaUri = uri
                val token = sessionToken ?: return@registerForActivityResult
                executeNetwork {
                    val prepared = runCatching {
                        val mime = contentResolver.getType(uri)?.lowercase()
                            ?: throw IllegalArgumentException("Could not identify this media format.")
                        require(mime == "image/jpeg" || mime == "image/png" || mime == "image/webp" || mime == "image/gif" || mime == "video/mp4" || mime == "video/webm") {
                            "Choose JPEG, PNG, WebP, GIF, MP4 or WebM media."
                        }
                        val extension = mime.substringAfter("/")
                        val bytes = contentResolver.openInputStream(uri)?.use { input ->
                            val output = java.io.ByteArrayOutputStream()
                            val buffer = ByteArray(32 * 1024)
                            var total = 0
                            while (true) {
                                val count = input.read(buffer)
                                if (count < 0) break
                                total += count
                                require(total <= 10 * 1024 * 1024) { "Status media must be 10 MB or smaller." }
                                output.write(buffer, 0, count)
                            }
                            output.toByteArray()
                        } ?: throw IllegalStateException("Could not read selected media.")
                        require(bytes.isNotEmpty()) { "Selected media is empty." }
                        Triple(android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP), mime, extension)
                    }
                    mainHandler.post {
                        if (isFinishing || isDestroyed || sessionToken != token || nativeShellViewModel.destination != NativeTopLevelDestination.Stories) return@post
                        prepared.onSuccess { (encoded, mime, _) ->
                            nativeStatusViewModel.publish("data:$mime;base64,$encoded", if (mime.startsWith("video/")) "video" else "image", "", "", token)
                            pendingStatusMediaUri = null
                        }.onFailure { error ->
                                pendingStatusMediaUri = null
                                nativeStatusViewModel.reportError(error.message ?: "Could not prepare status media.")
                            }
                    }
                }
            }
        }

        val postVideoPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && nativeShellViewModel.destination == NativeTopLevelDestination.Feed) {
                pendingPostMediaUris = listOf(uri)
            }
        }

        fun publishFeedPost(text: String) {
            val token = sessionToken ?: return
            val uris = pendingPostMediaUris.toList()
            if (text.isBlank() && uris.isEmpty()) return
            if (uris.size > 5) {
                nativeFeedViewModel.reportPublishError("Choose up to 5 photos, or one video.")
                return
            }
            executeNetwork {
                val files = runCatching {
                    var totalBytes = 0L
                    uris.mapIndexed { index, uri ->
                        val mime = contentResolver.getType(uri)?.lowercase()
                            ?: throw IllegalArgumentException("Could not identify selected media.")
                        require(mime.startsWith("image/") || (mime.startsWith("video/") && uris.size == 1)) {
                            "Choose up to 5 photos, or one video."
                        }
                        val extension = when (mime) {
                            "image/jpeg" -> "jpg"
                            "image/png" -> "png"
                            "image/webp" -> "webp"
                            "image/gif" -> "gif"
                            "video/mp4" -> "mp4"
                            "video/webm" -> "webm"
                            else -> throw IllegalArgumentException("Choose JPEG, PNG, WebP, GIF, MP4 or WebM media.")
                        }
                        val bytes = contentResolver.openInputStream(uri)?.use { input ->
                            val output = java.io.ByteArrayOutputStream()
                            val buffer = ByteArray(64 * 1024)
                            while (true) {
                                val count = input.read(buffer)
                                if (count < 0) break
                                totalBytes += count
                                require(totalBytes <= 50L * 1024 * 1024) { "Selected post media must total 50 MB or less." }
                                output.write(buffer, 0, count)
                            }
                            output.toByteArray()
                        } ?: throw IllegalStateException("Could not read selected media.")
                        require(bytes.isNotEmpty()) { "A selected file is empty." }
                        NativePostUploadFile(bytes, mime, "2chat-post-${index + 1}.$extension")
                    }
                }
                mainHandler.post {
                    if (isFinishing || isDestroyed || sessionToken != token ||
                        nativeShellViewModel.destination != NativeTopLevelDestination.Feed
                    ) return@post
                    files.onSuccess { prepared ->
                        nativeFeedViewModel.createPost(text, prepared, token)
                    }.onFailure { error ->
                        nativeFeedViewModel.reportPublishError(error.message ?: "Could not prepare post media.")
                    }
                }
            }
        }

        val groupImagePicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && selectedGroup?.optString("_id") == groupPendingImageId) {
                groupPendingImageUri = uri
                nativeGroupConversationViewModel.reportError("")
            } else {
                groupPendingImageUri = null
                groupPendingImageId = null
            }
        }

        fun loadConversation(receiver: String, before: String? = null) {
            val token = sessionToken ?: return
            ++conversationRequestId
            nativeConversationViewModel.load(receiver, token, before)
        }

        beginVoiceRecording = { replyAtStart ->
            val recorder = NativeVoiceRecorder(applicationContext)
            runCatching { recorder.start() }
                .onSuccess {
                    activeVoiceRecorder = recorder
                    activeVoiceReplyTarget = replyAtStart?.let { runCatching { JSONObject(it.toString()) }.getOrNull() }
                    isRecordingVoice = true
                    voiceError = ""
                    voiceLimitRunnable?.let(mainHandler::removeCallbacks)
                    voiceLimitRunnable = Runnable {
                        if (activeVoiceRecorder != null && !isFinishing && !isDestroyed) {
                            stopVoiceRecording(replyAtStart)
                            voiceError = "Two-minute limit reached. Sending your voice message."
                        }
                    }.also { mainHandler.postDelayed(it, 120_000L) }
                }
                .onFailure { error ->
                    recorder.cancel()
                    voiceError = error.message ?: "Could not start voice recording."
                }
        }

        stopVoiceRecording = stop@{ _: JSONObject? ->
            val activeRecorder = activeVoiceRecorder ?: return@stop
            val replyTarget = activeVoiceReplyTarget
            activeVoiceReplyTarget = null
            voiceLimitRunnable?.let(mainHandler::removeCallbacks)
            voiceLimitRunnable = null
            val recording = runCatching { activeRecorder.stop() }.getOrElse { error ->
                activeRecorder.cancel()
                activeVoiceRecorder = null
                isRecordingVoice = false
                voiceError = error.message ?: "Could not finish voice recording."
                return@stop
            }
            activeVoiceRecorder = null
            isRecordingVoice = false
            val token = sessionToken
            val receiver = selectedChatReceiver
            val requestId = conversationRequestId
            if (token.isNullOrBlank() || receiver.isNullOrBlank()) {
                recording.file.delete()
                voiceError = "Your session has expired. Sign in again."
                return@stop
            }
            executeNetwork {
                val result = runCatching {
                    val bytes = recording.file.readBytes()
                    NativeAuthApi.sendVoiceMessage(
                        receiver, bytes, recording.file.name, recording.durationSeconds, token, replyTarget
                    )
                }.getOrElse { error ->
                    NativeSendMessageResult(null, error.message ?: "Voice upload failed.", false, -1)
                }
                recording.file.delete()
                mainHandler.post {
                    if (!isFinishing && !isDestroyed &&
                        selectedChatReceiver == receiver && conversationRequestId == requestId
                    ) {
                        if (result.success && result.message != null) {
                            nativeConversationViewModel.append(result.message)
                            voiceError = ""
                            loadChatList()
                        } else {
                            voiceError = result.error
                        }
                    }
                }
            }
        }


        startGroupVoiceRecording = {
            val recorder = NativeVoiceRecorder(applicationContext)
            runCatching { recorder.start() }
                .onSuccess {
                    activeGroupVoiceRecorder = recorder
                    isRecordingGroupVoice = true
                    groupVoiceError = ""
                    groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                    groupVoiceLimitRunnable = Runnable {
                        if (activeGroupVoiceRecorder != null && !isFinishing && !isDestroyed) {
                            stopGroupVoiceRecording()
                            groupVoiceError = "Two-minute limit reached. Sending your group voice message."
                        }
                    }.also { mainHandler.postDelayed(it, 120_000L) }
                }
                .onFailure { error ->
                    recorder.cancel()
                    groupVoiceError = error.message ?: "Could not start group voice recording."
                }
        }

        stopGroupVoiceRecording = {
            val recorder = activeGroupVoiceRecorder
            if (recorder != null) {
                groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                groupVoiceLimitRunnable = null
                val recording = runCatching { recorder.stop() }.getOrElse { error ->
                    recorder.cancel()
                    activeGroupVoiceRecorder = null
                    isRecordingGroupVoice = false
                    groupVoiceError = error.message ?: "Could not finish group voice recording."
                    null
                }
                activeGroupVoiceRecorder = null
                isRecordingGroupVoice = false
                if (recording != null) {
                    val token = sessionToken
                    val groupId = selectedGroup?.optString("_id")
                    val requestId = groupConversationRequestId
                    if (token.isNullOrBlank() || groupId.isNullOrBlank()) {
                        recording.file.delete()
                        groupVoiceError = "Your session has expired. Sign in again."
                    } else if (!groupMessageSending) {
                        groupMessageSending = true
                        executeNetwork {
                            val result = runCatching {
                                NativeAuthApi.sendGroupMediaMessage(
                                    groupId, "voice", recording.file.readBytes(), "audio/mp4",
                                    recording.file.name, token, recording.durationSeconds
                                )
                            }.getOrElse { error ->
                                NativeSendMessageResult(null, error.message ?: "Group voice upload failed.", false, -1)
                            }
                            recording.file.delete()
                            mainHandler.post {
                                if (!isFinishing && !isDestroyed &&
                                    selectedGroup?.optString("_id") == groupId &&
                                    groupConversationRequestId == requestId
                                ) {
                                    groupMessageSending = false
                                    if (result.success && result.message != null) {
                                        nativeGroupConversationViewModel.append(result.message)
                                        groupVoiceError = ""
                                        nativeGroupConversationViewModel.reportError("")
                                        loadMyGroups()
                                    } else groupVoiceError = result.error
                                }
                            }
                        }
                    } else {
                        recording.file.delete()
                        groupVoiceError = "Another group message is still sending. Try again."
                    }
                }
            }
        }

        setContent {
            MaterialTheme {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    val usernameNow = signedInUsername
                    val notificationUiState by nativeNotificationsViewModel.state.collectAsState()
                    val profileUiState by nativeProfileViewModel.state.collectAsState()
                    val chatListUiState by nativeChatListViewModel.state.collectAsState()
                    val groupListUiState by nativeGroupListViewModel.state.collectAsState()
                    val conversationUiState by nativeConversationViewModel.state.collectAsState()
                    val groupConversationUiState by nativeGroupConversationViewModel.state.collectAsState()
                    val shortsUiState by nativeShortsViewModel.state.collectAsState()
                    val feedUiState by nativeFeedViewModel.state.collectAsState()
                    val statusUiState by nativeStatusViewModel.state.collectAsState()
                    val friendsUiState by nativeFriendsViewModel.state.collectAsState()
                    val exploreUiState by nativeExploreViewModel.state.collectAsState()
                    val pagesUiState by nativePagesViewModel.state.collectAsState()
                    LaunchedEffect(pagesUiState.checkoutUrl) {
                        val checkout = pagesUiState.checkoutUrl ?: return@LaunchedEffect
                        if (sessionToken.isNullOrBlank() || !NativeAuthApi.NativeVerificationInputPolicy.isTrustedPaystackCheckout(checkout)) {
                            nativePagesViewModel.reportError("Checkout link is no longer valid. Please sign in and try again.")
                        } else {
                            runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(checkout))) }
                                .onFailure { nativePagesViewModel.reportError("Unable to open Paystack checkout.") }
                            nativePagesViewModel.checkoutLaunched()
                        }
                    }
                    LaunchedEffect(feedUiState.actionMessage) {
                        if (feedUiState.actionMessage == "Post published.") pendingPostMediaUris = emptyList()
                    }
                    NativeNavigationHost(
                        destination = nativeShellViewModel.destination,
                        onDestinationChanged = nativeShellViewModel::navigateTo,
                        nestedBackEnabled = usernameNow != null && (selectedChatReceiver != null || selectedGroup != null),
                        onNestedBack = {
                            when {
                                                        selectedChatReceiver != null -> {
                                                            voiceLimitRunnable?.let(mainHandler::removeCallbacks)
                                                            voiceLimitRunnable = null
                                                            activeVoiceRecorder?.cancel()
                                                            activeVoiceRecorder = null
                                                            activeVoiceReplyTarget = null
                                                            pendingVoiceReply = null
                                                            isRecordingVoice = false
                                                            voiceError = ""
                                                            conversationRequestId++
                                                            selectedChatReceiver = null
                                                            nativeConversationViewModel.clear()
                                                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.ChatList)
                                                            loadChatList()
                                                        }
                                                        selectedGroup != null -> {
                                                            groupConversationRequestId++
                                                            groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                                                            groupVoiceLimitRunnable = null
                                                            activeGroupVoiceRecorder?.cancel()
                                                            activeGroupVoiceRecorder = null
                                                            isRecordingGroupVoice = false
                                                            groupPendingImageUri = null
                                                            groupPendingImageId = null
                                                            pendingGroupVoicePermission = false
                                                            pendingGroupVoiceGroupId = null
                                                            groupVoiceError = ""
                                                            groupMessageSending = false
                                                            selectedGroup = null
                                                            nativeGroupConversationViewModel.clear()
                                                            loadMyGroups()
                                                        }
                                                    }
                        }
                    ) {
                    if (isRestoringSession) {
                        Column(
                            modifier = Modifier.fillMaxSize(),
                            verticalArrangement = Arrangement.Center,
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            CircularProgressIndicator()
                            Spacer(Modifier.height(12.dp))
                            Text("Restoring your 2Chat session…")
                        }
                    } else if (usernameNow != null && selectedChatReceiver != null) {
                        NativeConversationScreen(
                            receiver = selectedChatReceiver!!,
                            messages = conversationUiState.messages,
                            isLoading = conversationUiState.loading,
                            errorMessage = conversationUiState.error,
                            hasMore = conversationUiState.hasMore,
                            onLoad = { loadConversation(selectedChatReceiver!!) },
                            onLoadOlder = {
                                val receiver = selectedChatReceiver!!
                                val cursor = conversationUiState.cursor
                                if (!cursor.isNullOrBlank()) loadConversation(receiver, cursor)
                            },
                            onPickImage = { reply ->
                                pendingImageReply = reply
                                imagePicker.launch("image/*")
                            },
                            isRecordingVoice = isRecordingVoice,
                            voiceError = voiceError,
                            onStartVoice = { replyTarget ->
                                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                    beginVoiceRecording(replyTarget)
                                } else {
                                    pendingVoiceReply = replyTarget
                                    voicePermissionLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                                }
                            },
                            onStopVoice = { replyTarget -> stopVoiceRecording(replyTarget) },
                            onSendText = { text, replyTarget, onResult ->
                                val token = sessionToken
                                val receiver = selectedChatReceiver
                                val conversationAtRequest = conversationRequestId
                                if (token.isNullOrBlank() || receiver.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.", null)
                                } else {
                                    executeNetwork {
                                        val result = NativeAuthApi.sendTextMessage(receiver, text, token, replyTarget)
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed &&
                                                selectedChatReceiver == receiver &&
                                                conversationRequestId == conversationAtRequest
                                            ) {
                                                if (result.success && result.message != null) {
                                                    nativeConversationViewModel.append(result.message)
                                                    // Keep the conversation preview and unread summary current
                                                    // when the user returns to the native chat list.
                                                    loadChatList()
                                                    onResult(true, "", result.message)
                                                } else {
                                                    onResult(false, result.error, null)
                                                }
                                            } else {
                                                // Always release the originating composer lock, but never
                                                // mutate the currently selected conversation with stale data.
                                                onResult(false, "", null)
                                            }
                                        }
                                    }
                                }
                            },
                            onReactMessage = { messageId, emoji, onResult ->
                                val token = sessionToken
                                val receiverAtRequest = selectedChatReceiver
                                val conversationAtRequest = conversationRequestId
                                if (token.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.", null)
                                } else {
                                    executeNetwork {
                                        val result = NativeAuthApi.reactToMessage(messageId, emoji, token)
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed &&
                                                selectedChatReceiver == receiverAtRequest &&
                                                conversationRequestId == conversationAtRequest
                                            ) {
                                                if (result.success && result.message != null) {
                                                    nativeConversationViewModel.update(result.message)
                                                    onResult(true, "", result.message)
                                                } else {
                                                    nativeConversationViewModel.reportError(result.error)
                                                    onResult(false, result.error, null)
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            onDeleteMessage = { messageId, forEveryone, onResult ->
                                val token = sessionToken
                                val receiverAtRequest = selectedChatReceiver
                                val conversationAtRequest = conversationRequestId
                                if (token.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.")
                                } else {
                                    executeNetwork {
                                        val result = if (forEveryone) {
                                            NativeAuthApi.deleteMessageForEveryone(messageId, token)
                                        } else {
                                            NativeAuthApi.deleteMessageForMe(messageId, token)
                                        }
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed &&
                                                selectedChatReceiver == receiverAtRequest &&
                                                conversationRequestId == conversationAtRequest
                                            ) {
                                                if (result.success) {
                                                    if (forEveryone) {
                                                        val existing = conversationUiState.messages.firstOrNull { it.optString("_id") == messageId }
                                                        if (existing != null) {
                                                            nativeConversationViewModel.update(
                                                                runCatching {
                                                                    JSONObject(existing.toString())
                                                                        .put("deletedForEveryone", true)
                                                                        .put("text", "")
                                                                        .put("image", "")
                                                                        .put("voice", "")
                                                                        .put("reactions", org.json.JSONArray())
                                                                }.getOrDefault(existing)
                                                            )
                                                        }
                                                    } else {
                                                        nativeConversationViewModel.remove(messageId)
                                                    }
                                                    loadChatList()
                                                    onResult(true, result.message)
                                                } else {
                                                    nativeConversationViewModel.reportError(result.message)
                                                    onResult(false, result.message)
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            onBack = {
                                // Stop and discard an unfinished recording before leaving this chat.
                                voiceLimitRunnable?.let(mainHandler::removeCallbacks)
                                voiceLimitRunnable = null
                                activeVoiceRecorder?.cancel()
                                activeVoiceRecorder = null
                                activeVoiceReplyTarget = null
                                pendingVoiceReply = null
                                isRecordingVoice = false
                                voiceError = ""
                                conversationRequestId++
                                selectedChatReceiver = null
                                nativeConversationViewModel.clear()
                                nativeShellViewModel.navigateTo(NativeTopLevelDestination.ChatList)
                                // Opening a conversation marks incoming messages as seen.
                                // Refresh the list so unread badges reflect the server state.
                                loadChatList()
                            }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.ChatList) {
                        NativeChatListScreen(
                            chats = chatListUiState.chats,
                            unreadPeople = chatListUiState.unreadPeople,
                            isLoading = chatListUiState.loading,
                            errorMessage = chatListUiState.error,
                            onRefresh = { loadChatList() },
                            onOpenChat = { receiver ->
                                pendingImageReply = null
                                pendingVoiceReply = null
                                voiceError = ""
                                conversationRequestId++
                                selectedChatReceiver = receiver
                                nativeConversationViewModel.clear()
                                loadConversation(receiver)
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Profile) {
                        NativeProfileScreen(
                            username = usernameNow,
                            profile = profileUiState.profile,
                            isRefreshing = profileUiState.refreshing,
                            isSaving = profileUiState.saving,
                            errorMessage = profileUiState.error,
                            saveMessage = profileUiState.saveMessage,
                            isUploadingImage = profileUiState.imageUploading,
                            imageMessage = profileUiState.imageMessage,
                            onRefresh = { refreshNativeProfile() },
                            onSave = { editedUsername, editedBio ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) {
                                    nativeProfileViewModel.save(editedUsername, editedBio, "")
                                } else {
                                    nativeProfileViewModel.save(editedUsername, editedBio, token) {
                                        signedInUsername = editedUsername
                                        refreshNativeProfile()
                                    }
                                }
                            },
                            onPickAvatar = { avatarPicker.launch("image/*") },
                            onPickCover = { coverPicker.launch("image/*") },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Notifications) {
                        NativeNotificationsScreen(
                            notifications = notificationUiState.items,
                            isLoading = notificationUiState.loading,
                            errorMessage = notificationUiState.error.orEmpty(),
                            onRefresh = { loadNativeNotifications() },
                            onOpenNotification = { notification ->
                                val token = sessionToken
                                val id = notification.optString("_id")
                                if (!token.isNullOrBlank() && id.isNotBlank()) {
                                    nativeNotificationsViewModel.markRead(id, token)
                                }
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Explore) {
                        NativeExploreScreen(
                            state = exploreUiState,
                            onQueryChange = { query -> nativeExploreViewModel.setQuery(query, sessionToken.orEmpty()) },
                            onSelectTab = { tab -> nativeExploreViewModel.selectTab(tab, sessionToken.orEmpty()) },
                            onRefresh = { nativeExploreViewModel.refresh(sessionToken.orEmpty()) },
                            onLoadMore = { nativeExploreViewModel.loadMore(sessionToken.orEmpty()) },
                            onFollowPerson = { target -> nativeExploreViewModel.toggleFollowPerson(target, sessionToken.orEmpty()) },
                            onFollowPage = { id, following -> nativeExploreViewModel.toggleFollowPage(id, following, sessionToken.orEmpty()) },
                            onOpenPage = { pageUsername -> nativeExploreViewModel.openPage(pageUsername, sessionToken.orEmpty()) },
                            onClosePage = { nativeExploreViewModel.closePage() },
                            onOpenShort = { video -> nativeShortsViewModel.openFromExplore(video); nativeShellViewModel.navigateTo(NativeTopLevelDestination.Shorts) },
                            followingUsernames = signedInProfile?.optJSONArray("following")?.let { array -> (0 until array.length()).mapNotNull { array.optString(it).takeIf(String::isNotBlank) }.toSet() } ?: emptySet(),
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Pages) {
                        NativePagesScreen(
                            state = pagesUiState,
                            onRefresh = { nativePagesViewModel.load(sessionToken.orEmpty()) },
                            onCreate = { name, handle, category, description ->
                                nativePagesViewModel.create(name, handle, category, description, sessionToken.orEmpty())
                            },
                            onUpdate = { id, name, handle, category, description ->
                                nativePagesViewModel.update(id, name, handle, category, description, sessionToken.orEmpty())
                            },
                            onDelete = { id -> nativePagesViewModel.delete(id, sessionToken.orEmpty()) },
                            onPickImage = { id, field -> pendingPageImageTarget = id to field; pageImagePicker.launch("image/*") },
                            onLoadInsights = { id -> nativePagesViewModel.loadInsights(id, sessionToken.orEmpty()) },
                            onCloseInsights = { nativePagesViewModel.closeInsights() },
                            onLoadFollowers = { id -> nativePagesViewModel.loadFollowers(id, sessionToken.orEmpty()) },
                            onLoadMoreFollowers = { id -> nativePagesViewModel.loadMoreFollowers(id, sessionToken.orEmpty()) },
                            onCloseFollowers = { nativePagesViewModel.closeFollowers() },
                            onLoadBlocks = { id -> nativePagesViewModel.loadBlocks(id, sessionToken.orEmpty()) },
                            onCloseBlocks = { nativePagesViewModel.closeBlocks() },
                            onBlockUser = { pageId, userId -> nativePagesViewModel.blockUser(pageId, userId, sessionToken.orEmpty()) },
                            onUnblockUser = { pageId, userId -> nativePagesViewModel.unblockUser(pageId, userId, sessionToken.orEmpty()) },
                            onSubmitVerification = { pageId, reason, links, paid ->
                                nativePagesViewModel.submitPageVerification(pageId, reason, links, paid, sessionToken.orEmpty())
                            },
                            onLoadVerifiedBadge = { nativePagesViewModel.loadVerifiedBadge(sessionToken.orEmpty()) },
                            onApplyVerifiedBadge = { fullName, reason, links ->
                                nativePagesViewModel.submitVerifiedBadgeApplication(fullName, reason, links, sessionToken.orEmpty())
                            },
                            onPayVerifiedBadge = { nativePagesViewModel.initializeVerifiedBadgePayment(sessionToken.orEmpty()) },
                            onVerifyPayment = { nativePagesViewModel.verifyCheckoutPayment(sessionToken.orEmpty()) },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Friends) {
                        NativeFriendsScreen(
                            friends = friendsUiState.friends,
                            requests = friendsUiState.requests,
                            searchResults = friendsUiState.searchResults,
                            blocked = friendsUiState.blocked,
                            followers = friendsUiState.followers,
                            following = friendsUiState.following,
                            loading = friendsUiState.loading,
                            busy = friendsUiState.busy,
                            message = friendsUiState.message,
                            error = friendsUiState.error,
                            onRefresh = { nativeFriendsViewModel.load(usernameNow, sessionToken.orEmpty()) },
                            onSendRequest = { target -> nativeFriendsViewModel.send(target, sessionToken.orEmpty(), usernameNow) },
                            onAccept = { id -> nativeFriendsViewModel.accept(id, sessionToken.orEmpty(), usernameNow) },
                            onReject = { id -> nativeFriendsViewModel.reject(id, sessionToken.orEmpty(), usernameNow) },
                            onToggleFollow = { target -> nativeFriendsViewModel.toggleFollow(target, sessionToken.orEmpty(), usernameNow) },
                            onSearch = { keyword -> nativeFriendsViewModel.search(keyword, sessionToken.orEmpty()) },
                            onLoadBlocked = { nativeFriendsViewModel.loadBlocked(sessionToken.orEmpty()) },
                            onUnblock = { id -> nativeFriendsViewModel.unblock(id, sessionToken.orEmpty()) },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Stories) {
                        NativeStatusScreen(
                            state = statusUiState,
                            username = usernameNow,
                            onRefresh = { loadStatuses() },
                            onPublishText = { text, background -> nativeStatusViewModel.publish("", "text", text, background, sessionToken.orEmpty()) },
                            onPickMedia = { statusMediaPicker.launch("*/*") },
                            onOpenStatus = { status -> nativeStatusViewModel.markViewed(status.optString("_id"), sessionToken.orEmpty()) },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Feed) {
                        NativeFeedScreen(
                            posts = feedUiState.posts,
                            username = usernameNow,
                            isLoading = feedUiState.loading,
                            errorMessage = feedUiState.error,
                            actionMessage = feedUiState.actionMessage,
                            busyPostIds = feedUiState.busyPostIds,
                            isPublishing = feedUiState.publishing,
                            onPublishTextPost = { text -> publishFeedPost(text) },
                            onPickPhotos = { postPhotosPicker.launch("image/*") },
                            onPickVideo = { postVideoPicker.launch("video/*") },
                            selectedMediaCount = pendingPostMediaUris.size,
                            onClearSelectedMedia = { pendingPostMediaUris = emptyList() },
                            onRefresh = { nativeFeedViewModel.load(sessionToken.orEmpty()) },
                            onLike = { postId -> nativeFeedViewModel.like(postId, sessionToken.orEmpty()) },
                            onComment = { postId, text -> nativeFeedViewModel.comment(postId, text, sessionToken.orEmpty()) },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) {
                        NativeShortsScreen(
                            videos = shortsUiState.videos,
                            username = usernameNow,
                            isLoading = shortsUiState.loading,
                            errorMessage = shortsUiState.error,
                            savedVideoIds = shortsUiState.savedVideoIds,
                            followedCreators = run {
                                val following = signedInProfile?.optJSONArray("following")
                                (0 until (following?.length() ?: 0)).mapNotNull { index ->
                                    val item = following?.opt(index)
                                    when (item) {
                                        is JSONObject -> item.optString("username").takeIf { it.isNotBlank() && it != "null" }
                                        is String -> item.takeIf { it.isNotBlank() && it != "null" }
                                        else -> null
                                    }
                                }.toSet()
                            },
                            pendingVideoUri = pendingShortVideoUri,
                            isUploading = isUploadingShort,
                            onPickVideo = { shortVideoPicker.launch("video/*") },
                            onCancelUpload = { pendingShortVideoUri = null },
                            onUploadVideo = { uri, caption, hashtags, onResult ->
                                val token = sessionToken
                                val requestId = shortRequestId
                                if (token.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.")
                                } else if (!isUploadingShort) {
                                    isUploadingShort = true
                                    val mimeType = contentResolver.getType(uri)?.lowercase() ?: "video/mp4"
                                    if (!mimeType.startsWith("video/")) {
                                        isUploadingShort = false
                                        onResult(false, "Choose a valid video file.")
                                    } else {
                                        val extension = when (mimeType) {
                                            "video/quicktime" -> "mov"
                                            "video/webm" -> "webm"
                                            "video/3gpp" -> "3gp"
                                            else -> "mp4"
                                        }
                                        executeNetwork {
                                            val input = runCatching { contentResolver.openInputStream(uri) }.getOrNull()
                                            mainHandler.post {
                                                if (input == null) {
                                                    isUploadingShort = false
                                                    onResult(false, "Could not read the selected video.")
                                                } else if (isFinishing || isDestroyed || requestId != shortRequestId) {
                                                    input.close()
                                                    isUploadingShort = false
                                                    onResult(false, "Shorts screen changed before upload completed.")
                                                } else {
                                                    nativeShortsViewModel.upload(
                                                        input, mimeType, "2chat-short.$extension", caption, hashtags, token
                                                    ) { result ->
                                                        if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts && requestId == shortRequestId) {
                                                            isUploadingShort = false
                                                            if (result.success && result.video != null) {
                                                                onResult(true, result.message)
                                                                loadShorts()
                                                            } else onResult(false, result.message)
                                                        } else {
                                                            isUploadingShort = false
                                                            onResult(false, "Shorts screen changed before upload completed.")
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            onRefresh = { loadShorts() },
                            onView = { videoId ->
                                val token = sessionToken
                                if (!token.isNullOrBlank()) nativeShortsViewModel.view(videoId, token)
                            },
                            onLike = { videoId, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else nativeShortsViewModel.like(videoId, token) { result ->
                                    if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message)
                                }
                            },
                            onComment = { videoId, text, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else nativeShortsViewModel.comment(videoId, text, token) { result ->
                                    if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message)
                                }
                            },
                            onSave = { videoId, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else nativeShortsViewModel.save(videoId, token) { result ->
                                    if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message)
                                }
                            },
                            onShare = { video ->
                                val videoId = video.optString("_id")
                                val shareUrl = "${NativeApiConfig.baseUrl}/shorts.html?video=${Uri.encode(videoId)}"
                                runCatching {
                                    startActivity(Intent.createChooser(
                                        Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_TEXT, "Watch this Short on 2Chat: $shareUrl")
                                        },
                                        "Share Short"
                                    ))
                                }
                                val token = sessionToken
                                if (!token.isNullOrBlank()) nativeShortsViewModel.share(videoId, token)
                            },
                            onFollow = { creator, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else nativeShortsViewModel.followCreator(creator, token) { result ->
                                    if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message)
                                }
                            },
                            onBack = {
                                nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home)
                                shortRequestId++
                                pendingShortVideoUri = null
                                isUploadingShort = false
                            }
                        )
                    } else if (usernameNow != null && selectedGroup != null) {
                        NativeGroupConversationScreen(
                            group = selectedGroup!!,
                            messages = groupConversationUiState.messages,
                            isLoading = groupConversationUiState.loading,
                            hasOlderMessages = groupConversationUiState.hasMore,
                            isLoadingOlder = groupConversationUiState.loadingOlder,
                            isSending = groupMessageSending,
                            errorMessage = groupConversationUiState.error,
                            pendingImageUri = groupPendingImageUri,
                            isRecordingVoice = isRecordingGroupVoice,
                            voiceError = groupVoiceError,
                            onRefresh = { loadGroupConversation(selectedGroup!!.optString("_id")) },
                            onLoadOlder = { loadOlderGroupMessages(selectedGroup!!.optString("_id")) },
                            onPickImage = {
                                groupPendingImageId = selectedGroup?.optString("_id")
                                groupImagePicker.launch("image/*")
                            },
                            onCancelImage = {
                                groupPendingImageUri = null
                                groupPendingImageId = null
                            },
                            onSendImage = { uri, onResult ->
                                val token = sessionToken
                                val groupId = selectedGroup?.optString("_id")
                                val requestId = groupConversationRequestId
                                if (token.isNullOrBlank() || groupId.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.", null)
                                } else if (!groupMessageSending) {
                                    groupMessageSending = true
                                    executeNetwork {
                                        val result = runCatching {
                                            val mimeType = contentResolver.getType(uri)?.lowercase()
                                                ?: throw IllegalStateException("Could not identify this image format.")
                                            val extension = when (mimeType) {
                                                "image/jpeg" -> "jpg"
                                                "image/png" -> "png"
                                                "image/webp" -> "webp"
                                                "image/gif" -> "gif"
                                                else -> throw IllegalArgumentException("Choose a JPEG, PNG, WebP or GIF image.")
                                            }
                                            val bytes = contentResolver.openInputStream(uri)?.use { input ->
                                                val output = java.io.ByteArrayOutputStream()
                                                val buffer = ByteArray(8192)
                                                var total = 0
                                                while (true) {
                                                    val count = input.read(buffer)
                                                    if (count < 0) break
                                                    total += count
                                                    require(total <= 10 * 1024 * 1024) { "Photo must be 10 MB or smaller." }
                                                    output.write(buffer, 0, count)
                                                }
                                                output.toByteArray()
                                            } ?: throw IllegalStateException("Could not read the selected photo.")
                                            require(bytes.isNotEmpty()) { "The selected photo is empty." }
                                            NativeAuthApi.sendGroupMediaMessage(
                                                groupId, "image", bytes, mimeType, "2chat-group-photo.$extension", token
                                            )
                                        }.getOrElse { error ->
                                            NativeSendMessageResult(null, error.message ?: "Group photo upload failed.", false, -1)
                                        }
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed &&
                                                selectedGroup?.optString("_id") == groupId &&
                                                groupConversationRequestId == requestId
                                            ) {
                                                groupMessageSending = false
                                                if (result.success && result.message != null) {
                                                    nativeGroupConversationViewModel.append(result.message)
                                                    nativeGroupConversationViewModel.reportError("")
                                                    groupVoiceError = ""
                                                    onResult(true, "", result.message)
                                                    loadMyGroups()
                                                } else onResult(false, result.error, null)
                                            } else onResult(false, "Group changed before the photo finished uploading.", null)
                                        }
                                    }
                                }
                            },
                            onStartVoice = {
                                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                    startGroupVoiceRecording()
                                } else {
                                    pendingGroupVoicePermission = true
                                    pendingGroupVoiceGroupId = selectedGroup?.optString("_id")
                                    voicePermissionLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                                }
                            },
                            onStopVoice = { stopGroupVoiceRecording() },
                            onSendText = { text, onResult ->
                                val token = sessionToken
                                val groupId = selectedGroup?.optString("_id")
                                val requestId = groupConversationRequestId
                                if (token.isNullOrBlank() || groupId.isNullOrBlank()) {
                                    onResult(false, "Your session has expired. Sign in again.", null)
                                } else if (!groupMessageSending) {
                                    groupMessageSending = true
                                    executeNetwork {
                                        val result = NativeAuthApi.sendGroupTextMessage(groupId, text, token)
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed &&
                                                selectedGroup?.optString("_id") == groupId &&
                                                groupConversationRequestId == requestId
                                            ) {
                                                groupMessageSending = false
                                                if (result.success && result.message != null) {
                                                    nativeGroupConversationViewModel.append(result.message)
                                                    nativeGroupConversationViewModel.reportError("")
                                                    onResult(true, "", result.message)
                                                    loadMyGroups()
                                                } else {
                                                    onResult(false, result.error, null)
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            onBack = {
                                groupConversationRequestId++
                                groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                                groupVoiceLimitRunnable = null
                                activeGroupVoiceRecorder?.cancel()
                                activeGroupVoiceRecorder = null
                                isRecordingGroupVoice = false
                                groupPendingImageUri = null
                                groupPendingImageId = null
                                pendingGroupVoicePermission = false
                                pendingGroupVoiceGroupId = null
                                groupVoiceError = ""
                                // Release the composer lock when leaving while a send is in flight.
                                groupMessageSending = false
                                selectedGroup = null
                                nativeGroupConversationViewModel.clear()
                                loadMyGroups()
                            }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.GroupList) {
                        NativeGroupListScreen(
                            groups = groupListUiState.groups,
                            isLoading = groupListUiState.loading,
                            errorMessage = groupListUiState.error,
                            onRefresh = { loadMyGroups() },
                            onOpenGroup = { group ->
                                groupConversationRequestId++
                                groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                                groupVoiceLimitRunnable = null
                                activeGroupVoiceRecorder?.cancel()
                                activeGroupVoiceRecorder = null
                                isRecordingGroupVoice = false
                                groupPendingImageUri = null
                                groupPendingImageId = null
                                pendingGroupVoicePermission = false
                                pendingGroupVoiceGroupId = null
                                groupVoiceError = ""
                                // A previous group's stale response must not keep the new composer locked.
                                groupMessageSending = false
                                selectedGroup = group
                                nativeGroupConversationViewModel.clear()
                                loadGroupConversation(group.optString("_id"))
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null) {
                        NativeHomeScreen(username = usernameNow, profile = signedInProfile, onOpenExplore = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Explore)
                            nativeExploreViewModel.refresh(sessionToken.orEmpty())
                        }, onOpenFriends = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Friends)
                            nativeFriendsViewModel.load(usernameNow, sessionToken.orEmpty())
                        }, onOpenPages = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Pages)
                            nativePagesViewModel.load(sessionToken.orEmpty())
                            nativePagesViewModel.loadVerifiedBadge(sessionToken.orEmpty())
                        }, onOpenStories = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Stories)
                            loadStatuses()
                        }, onOpenFeed = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Feed)
                            nativeFeedViewModel.load(sessionToken.orEmpty())
                        }, onOpenChats = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.ChatList)
                            loadChatList()
                        }, onOpenGroups = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.GroupList)
                            loadMyGroups()
                        }, onOpenShorts = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Shorts)
                            loadShorts()
                        }, onOpenNotifications = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Notifications)
                            loadNativeNotifications()
                        }, onOpenProfile = {
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Profile)
                            refreshNativeProfile()
                        }) {
                            // Invalidate in-flight callbacks and discard all account-scoped UI state.
                            nativeChatListViewModel.clear()
                            nativeGroupListViewModel.clear()
                            conversationRequestId++
                            groupConversationRequestId++
                            voiceLimitRunnable?.let(mainHandler::removeCallbacks)
                            voiceLimitRunnable = null
                            activeVoiceRecorder?.cancel()
                            activeVoiceRecorder = null
                            activeVoiceReplyTarget = null
                            isRecordingVoice = false
                            groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
                            groupVoiceLimitRunnable = null
                            activeGroupVoiceRecorder?.cancel()
                            activeGroupVoiceRecorder = null
                            isRecordingGroupVoice = false
                            groupPendingImageUri = null
                            groupPendingImageId = null
                            pendingGroupVoicePermission = false
                            pendingGroupVoiceGroupId = null
                            groupVoiceError = ""
                            val previousAuthToken = sessionToken
                            NativeSessionStore.clear(applicationContext)
                            pendingFcmToken.clear()
                            pendingImageReply = null
                            pendingVoiceReply = null
                            requestSessionId = NativeAuthApi.beginRequestSession()
                            previousAuthToken?.let(::enqueueFcmTokenCleanup)
                            sessionToken = null
                            signedInUsername = null
                            signedInProfile = null
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home)
                            nativeProfileViewModel.cancelPendingWork()
                            nativeNotificationsViewModel.clear()
                            shortRequestId++
                            pendingShortVideoUri = null
                            isUploadingShort = false
                            selectedChatReceiver = null
                            nativeChatListViewModel.clear()
                            nativeGroupListViewModel.clear()
                            nativeConversationViewModel.clear()
                            nativeGroupConversationViewModel.clear()
                            nativeShortsViewModel.clear()
                            nativeFeedViewModel.clear()
                            nativePagesViewModel.clear()
                            nativeStatusViewModel.clear()
                            nativeFriendsViewModel.clear()
                            nativeExploreViewModel.clear()
                            selectedGroup = null
                            groupMessageSending = false
                            voiceError = ""
                        }
                    } else {
                        NativeAuthScreen(
                            onLogin = { identifier, password, onResult ->
                                executeNetwork {
                                    val result = NativeAuthApi.login(identifier, password)
                                    val profile = if (result.success && result.token != null && result.username != null) NativeAuthApi.getMyProfile(result.username, result.token) else null
                                    mainHandler.post {
                                        if (!isFinishing && !isDestroyed) {
                                            var resultForUi = result
                                            if (result.success && result.token != null && result.username != null) {
                                                requestSessionId = NativeAuthApi.beginRequestSession()
                                                sessionToken = result.token
                                                syncNativeFcmToken()
                                                val sessionSaved = NativeSessionStore.save(applicationContext, result.token, result.username)
                                                if (!sessionSaved) {
                                                    resultForUi = result.copy(
                                                        message = "Signed in, but this device could not save the session. You may need to sign in again after closing 2Chat."
                                                    )
                                                }
                                                signedInUsername = result.username
                                                signedInProfile = profile?.user
                                            }
                                            onResult(resultForUi)
                                        }
                                    }
                                }
                            },
                            onVerifyEmailOtp = { email, otp, onResult ->
                                executeNetwork {
                                    val result = NativeAuthApi.verifyEmailOtp(email, otp)
                                    val profile = if (result.success && result.token != null && result.username != null) NativeAuthApi.getMyProfile(result.username, result.token) else null
                                    mainHandler.post {
                                        if (!isFinishing && !isDestroyed) {
                                            if (result.success && result.token != null && result.username != null) {
                                                requestSessionId = NativeAuthApi.beginRequestSession()
                                                sessionToken = result.token
                                                syncNativeFcmToken()
                                                NativeSessionStore.save(applicationContext, result.token, result.username)
                                                signedInUsername = result.username
                                                signedInProfile = profile?.user
                                            }
                                            onResult(result)
                                        }
                                    }
                                }
                            },
                            onResendEmailOtp = { email, onResult ->
                                executeNetwork {
                                    val result = NativeAuthApi.resendEmailOtp(email)
                                    mainHandler.post { if (!isFinishing && !isDestroyed) onResult(result) }
                                }
                            },
                            onRegister = { fields, onResult ->
                                executeNetwork {
                                    val result = NativeAuthApi.register(
                                        username = fields[0], firstName = fields[1], lastName = fields[2],
                                        email = fields[3], phoneNumber = fields[4], dateOfBirth = fields[5],
                                        password = fields[6], referralCode = fields[7]
                                    )
                                    val profile = if (result.success && result.token != null && result.username != null) NativeAuthApi.getMyProfile(result.username, result.token) else null
                                    mainHandler.post {
                                        if (!isFinishing && !isDestroyed) {
                                            var resultForUi = result
                                            if (result.success && result.token != null && result.username != null) {
                                                requestSessionId = NativeAuthApi.beginRequestSession()
                                                sessionToken = result.token
                                                syncNativeFcmToken()
                                                val sessionSaved = NativeSessionStore.save(applicationContext, result.token, result.username)
                                                if (!sessionSaved) {
                                                    resultForUi = result.copy(
                                                        message = "Account created, but this device could not save the session. You may need to sign in again after closing 2Chat."
                                                    )
                                                }
                                                signedInUsername = result.username
                                                signedInProfile = profile?.user
                                            }
                                            onResult(resultForUi)
                                        }
                                    }
                                }
                            }
                        )
                    }
                    }
                }
            }
        }

        executeNetwork {
            val token = NativeSessionStore.read(applicationContext)
            val username = NativeSessionStore.readUsername(applicationContext)
            val profile = if (!token.isNullOrBlank() && !username.isNullOrBlank()) {
                NativeAuthApi.getMyProfile(username, token)
            } else null
            mainHandler.post {
                if (!isFinishing && !isDestroyed) {
                    if (shouldKeepStoredSession(
                            hasToken = !token.isNullOrBlank(),
                            hasUsername = !username.isNullOrBlank(),
                            profileHttpStatus = profile?.httpStatus
                        )
                    ) {
                        // A temporary network/server failure must not sign the user out.
                        sessionToken = token
                        syncNativeFcmToken()
                        signedInUsername = username
                        signedInProfile = profile?.user
                    } else {
                        // Clear only when credentials are missing or the server rejects the token.
                        NativeSessionStore.clear(applicationContext)
                    }
                    isRestoringSession = false
                }
            }
        }
    }

    /**
     * Keep the newest FCM token even when Firebase refreshes it while a previous
     * token lookup or registration request is still running.
     *
     * This method and its completion callbacks run on the main thread. Network
     * registration itself remains on the Activity-scoped network executor.
     */
    private fun syncNativeFcmToken(refreshedToken: String? = null) {
        val authToken = sessionToken?.takeIf { it.isNotBlank() } ?: return
        nativeFcmTokensByAuth.keys.filter { it != authToken }.toList().forEach(::enqueueFcmTokenCleanup)
        refreshedToken?.trim()?.takeIf { it.isNotEmpty() }?.let {
            pendingFcmToken.offer(it)
        }
        if (fcmSyncInProgress) return

        val queuedToken = pendingFcmToken.take()
        if (queuedToken != null) {
            registerNativeFcmToken(authToken, queuedToken)
            return
        }

        fcmSyncInProgress = true
        FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
            if (isFinishing || isDestroyed) {
                fcmSyncInProgress = false
                return@addOnCompleteListener
            }
            if (sessionToken != authToken) {
                fcmSyncInProgress = false
                // A sign-out/sign-in may have happened while Firebase was
                // resolving the previous account's token request.
                if (!sessionToken.isNullOrBlank()) syncNativeFcmToken()
                return@addOnCompleteListener
            }

            if (!task.isSuccessful) {
                fcmSyncInProgress = false
                android.util.Log.w("2ChatFCM", "Could not obtain native FCM token.", task.exception)
                if (pendingFcmToken.hasPending()) syncNativeFcmToken()
                return@addOnCompleteListener
            }

            val fetchedToken = task.result?.trim().orEmpty()
            // A refresh broadcast may have supplied a newer token while this
            // asynchronous Firebase lookup was in progress. Never overwrite it.
            if (fetchedToken.isNotBlank()) pendingFcmToken.offerIfEmpty(fetchedToken)
            fcmSyncInProgress = false
            if (pendingFcmToken.hasPending()) syncNativeFcmToken()
        }
    }

    private fun registerNativeFcmToken(authToken: String, pushToken: String) {
        fcmSyncInProgress = true
        executeNetwork {
            val result = NativeAuthApi.registerFcmToken(authToken, pushToken)
            if (!result.success) {
                android.util.Log.w("2ChatFCM", "Native FCM registration failed: ${result.message}")
            } else {
                android.util.Log.d("2ChatFCM", "Native FCM token registered.")
            }
            mainHandler.post {
                fcmSyncInProgress = false
                if (isFinishing || isDestroyed) return@post

                if (result.success) {
                    // Track only tokens the backend actually accepted. If the user
                    // signed out or switched accounts while the request was running,
                    // immediately schedule removal under the account that registered it.
                    nativeFcmTokensByAuth.getOrPut(authToken) { linkedSetOf() }.add(pushToken)
                    if (sessionToken != authToken) {
                        enqueueFcmTokenCleanup(authToken)
                    }
                }

                if (sessionToken != authToken) {
                    if (!sessionToken.isNullOrBlank()) syncNativeFcmToken()
                } else if (pendingFcmToken.hasPending()) {
                    syncNativeFcmToken()
                }
            }
        }
    }

    /**
     * Remove every FCM token registered by this native Activity for an account.
     * Requests are queued on the single-thread executor, so a token registration
     * already in flight is completed before its matching removal request.
     */
    private fun enqueueFcmTokenCleanup(authToken: String) {
        val tokens = nativeFcmTokensByAuth.remove(authToken)?.toList().orEmpty()
        tokens.forEach { pushToken ->
            executeNetwork {
                val result = NativeAuthApi.unregisterFcmToken(authToken, pushToken)
                if (!result.success) {
                    android.util.Log.w("2ChatFCM", "Native FCM cleanup failed: ${result.message}")
                }
            }
        }
    }

    private fun executeNetwork(block: () -> Unit) {
        val sessionId = requestSessionId
        networkExecutor.execute {
            NativeAuthApi.withRequestSession(sessionId, block)
        }
    }

    override fun onDestroy() {
        if (fcmTokenReceiverRegistered) {
            runCatching { unregisterReceiver(fcmTokenReceiver) }
            fcmTokenReceiverRegistered = false
        }

        voiceLimitRunnable?.let(mainHandler::removeCallbacks)
        voiceLimitRunnable = null
        activeVoiceRecorder?.cancel()
        activeVoiceRecorder = null
        groupVoiceLimitRunnable?.let(mainHandler::removeCallbacks)
        groupVoiceLimitRunnable = null
        activeGroupVoiceRecorder?.cancel()
        activeGroupVoiceRecorder = null
        networkExecutor.shutdownNow()
        NativeAuthApi.cancelActiveRequests(requestSessionId)
        sessionToken = null
        pendingFcmToken.clear()
        super.onDestroy()
    }
}

@Composable
private fun NativeAuthScreen(
    onLogin: (String, String, (NativeLoginResult) -> Unit) -> Unit,
    onRegister: (List<String>, (NativeLoginResult) -> Unit) -> Unit,
    onVerifyEmailOtp: (String, String, (NativeLoginResult) -> Unit) -> Unit,
    onResendEmailOtp: (String, (NativeActionResult) -> Unit) -> Unit
) {
    var isRegisterMode by remember { mutableStateOf(false) }
    var identifier by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var firstName by remember { mutableStateOf("") }
    var lastName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var dateOfBirth by remember { mutableStateOf("") }
    var referralCode by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var operationSucceeded by remember { mutableStateOf(false) }
    var requiresOtp by remember { mutableStateOf(false) }
    var pendingOtpEmail by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }
    var otpStatus by remember { mutableStateOf("") }
    var resendCooldownSeconds by remember { mutableStateOf(0) }

    LaunchedEffect(resendCooldownSeconds) {
        if (resendCooldownSeconds > 0) {
            kotlinx.coroutines.delay(1000)
            resendCooldownSeconds -= 1
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 28.dp, vertical = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = "2Chat",
            fontSize = 36.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        Text(
            text = if (requiresOtp) "Verify your email" else if (isRegisterMode) "Create your account" else "Welcome back",
            modifier = Modifier.padding(top = 8.dp),
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.SemiBold
        )
        Text(
            text = if (requiresOtp) "Complete email verification to continue." else if (isRegisterMode) "Join 2Chat and connect with people." else "Sign in to continue to your account.",
            modifier = Modifier.padding(top = 6.dp, bottom = 24.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        if (!requiresOtp && isRegisterMode) {
            AuthField(firstName, { firstName = it; statusMessage = "" }, "First name", !isLoading)
            AuthField(lastName, { lastName = it; statusMessage = "" }, "Last name", !isLoading)
            AuthField(username, { username = it; statusMessage = "" }, "Username", !isLoading)
            AuthField(email, { email = it; statusMessage = "" }, "Email address", !isLoading)
            AuthField(phone, { phone = it; statusMessage = "" }, "Phone (+234...)", !isLoading)
            AuthField(dateOfBirth, { dateOfBirth = it; statusMessage = "" }, "Date of birth (YYYY-MM-DD)", !isLoading)
            AuthField(referralCode, { referralCode = it; statusMessage = "" }, "Referral code (optional)", !isLoading)
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; statusMessage = "" },
                modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                label = { Text("Password (at least 8 characters)") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                enabled = !isLoading
            )
        } else if (!requiresOtp) {
            AuthField(identifier, { identifier = it; statusMessage = "" }, "Email, username or phone", !isLoading)
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; statusMessage = "" },
                modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                enabled = !isLoading
            )
        }

        if (!requiresOtp) Spacer(modifier = Modifier.height(18.dp))

        if (!requiresOtp) Button(
            onClick = {
                statusMessage = ""
                operationSucceeded = false

                if (isRegisterMode) {
                    val fields = listOf(username, firstName, lastName, email, phone, dateOfBirth, password, referralCode)
                    val validationMessage = validateNativeRegistration(
                        username, firstName, lastName, email, phone, dateOfBirth, password, referralCode
                    )
                    if (validationMessage != null) {
                        statusMessage = validationMessage
                    } else {
                        isLoading = true
                        onRegister(fields) { result ->
                            isLoading = false
                            if (result.requiresEmailVerification && !result.email.isNullOrBlank()) {
                                requiresOtp = true
                                pendingOtpEmail = result.email
                                otpStatus = result.message
                                otpCode = ""
                                resendCooldownSeconds = 60
                            }
                            statusMessage = if (result.success && result.username != null) {
                                "Account created. Welcome, @${result.username}!"
                            } else result.message
                            operationSucceeded = result.success
                        }
                    }
                } else {
                    if (identifier.isBlank() || password.isEmpty()) {
                        statusMessage = "Enter your email, username or phone and password."
                    } else {
                        isLoading = true
                        onLogin(identifier, password) { result ->
                            isLoading = false
                            if (result.requiresEmailVerification && !result.email.isNullOrBlank()) {
                                requiresOtp = true
                                pendingOtpEmail = result.email
                                otpStatus = result.message
                                otpCode = ""
                                resendCooldownSeconds = 60
                            }
                            statusMessage = if (result.success && result.username != null) {
                                "Signed in as @${result.username}."
                            } else result.message
                            operationSucceeded = result.success
                        }
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            enabled = !isLoading
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.height(22.dp),
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp
                )
            } else {
                Text(if (isRegisterMode) "Create account" else "Sign in")
            }
        }

        if (requiresOtp) {
            Text("Email verification", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 12.dp))
            Text("Enter the 6-digit code sent to $pendingOtpEmail", style = MaterialTheme.typography.bodySmall)
            OutlinedTextField(
                value = otpCode,
                onValueChange = { otpCode = it.filter(Char::isDigit).take(6); otpStatus = "" },
                modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                label = { Text("6-digit verification code") },
                singleLine = true,
                enabled = !isLoading
            )
            Button(
                onClick = {
                    if (otpCode.length != 6) {
                        otpStatus = "Enter the 6-digit verification code."
                    } else {
                        isLoading = true
                        onVerifyEmailOtp(pendingOtpEmail, otpCode) { result ->
                            isLoading = false
                            if (result.success) {
                                requiresOtp = false
                                operationSucceeded = true
                                statusMessage = "Email verified successfully."
                            } else {
                                otpStatus = result.message
                            }
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = !isLoading
            ) { Text("Verify email") }
            TextButton(
                onClick = {
                    isLoading = true
                    onResendEmailOtp(pendingOtpEmail) { result ->
                        isLoading = false
                        otpStatus = result.message
                        if (result.success) resendCooldownSeconds = 60
                    }
                },
                enabled = !isLoading && resendCooldownSeconds == 0
            ) {
                Text(if (resendCooldownSeconds > 0) "Resend code in ${resendCooldownSeconds}s" else "Resend code")
            }
            if (otpStatus.isNotBlank()) Text(otpStatus, color = MaterialTheme.colorScheme.error)
        }

        if (!requiresOtp && statusMessage.isNotBlank()) {
            Text(
                text = statusMessage,
                modifier = Modifier.padding(top = 16.dp),
                color = if (operationSucceeded) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium
            )
        }

        if (!requiresOtp) {
            TextButton(
                onClick = {
                    isRegisterMode = !isRegisterMode
                    statusMessage = ""
                    operationSucceeded = false
                    password = ""
                },
                enabled = !isLoading,
                modifier = Modifier.padding(top = 10.dp)
            ) {
                Text(if (isRegisterMode) "Already have an account? Sign in" else "New to 2Chat? Create account")
            }
        } else {
            TextButton(
                onClick = {
                    requiresOtp = false
                    pendingOtpEmail = ""
                    otpCode = ""
                    otpStatus = ""
                    resendCooldownSeconds = 0
                    statusMessage = ""
                    password = ""
                    isRegisterMode = false
                },
                enabled = !isLoading,
                modifier = Modifier.padding(top = 10.dp)
            ) {
                Text("Use a different account")
            }
        }
    }
}

/**
 * Mirrors the backend's registration constraints to catch avoidable input errors
 * before making a request. The backend remains the authoritative validator.
 */
private fun validateNativeRegistration(
    username: String,
    firstName: String,
    lastName: String,
    email: String,
    phone: String,
    dateOfBirth: String,
    password: String,
    referralCode: String
): String? {
    val cleanUsername = username.trim()
    val cleanFirstName = firstName.trim()
    val cleanLastName = lastName.trim()
    val cleanEmail = email.trim()
    val cleanPhone = phone.trim()
    val cleanReferralCode = referralCode.trim()

    if (listOf(cleanUsername, cleanFirstName, cleanLastName, cleanEmail, cleanPhone, dateOfBirth, password).any { it.isBlank() }) {
        return "Please complete all required fields."
    }
    if (cleanFirstName.length > 50 || cleanLastName.length > 50 ||
        Regex("[<>]").containsMatchIn(cleanFirstName + cleanLastName)
    ) {
        return "First and last names must be valid and no longer than 50 characters."
    }
    if (cleanUsername.length !in 3..30 ||
        !Regex("^[a-zA-Z0-9][a-zA-Z0-9._-]{1,28}[a-zA-Z0-9]$").matches(cleanUsername)
    ) {
        return "Username must be 3-30 characters and use only letters, numbers, dots, underscores or hyphens."
    }
    if (!Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(cleanEmail)) {
        return "Please enter a valid email address."
    }
    if (!Regex("^\\+[1-9]\\d{7,14}$").matches(cleanPhone)) {
        return "Use an international phone number, e.g. +2348012345678."
    }
    if (password.length !in 8..128) {
        return "Password must be between 8 and 128 characters."
    }
    if (!Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(dateOfBirth)) {
        return "Enter date of birth as YYYY-MM-DD."
    }

    val parts = dateOfBirth.split("-").map { it.toIntOrNull() ?: return "Enter a valid date of birth." }
    val birthDate = GregorianCalendar(TimeZone.getTimeZone("UTC")).apply {
        isLenient = false
        clear()
        set(parts[0], parts[1] - 1, parts[2], 0, 0, 0)
        set(Calendar.MILLISECOND, 0)
    }
    val birthMillis = try {
        birthDate.timeInMillis
    } catch (_: IllegalArgumentException) {
        return "Enter a valid date of birth."
    }
    val today = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    if (birthMillis > today.timeInMillis) return "Date of birth cannot be in the future."

    var age = today.get(Calendar.YEAR) - parts[0]
    val birthdayNotReached = today.get(Calendar.MONTH) < parts[1] - 1 ||
        (today.get(Calendar.MONTH) == parts[1] - 1 && today.get(Calendar.DAY_OF_MONTH) < parts[2])
    if (birthdayNotReached) age--
    if (age < 18) return "You must be at least 18 years old to create a 2Chat account."

    if (cleanReferralCode.isNotEmpty() && !Regex("^[A-Fa-f0-9]{8}$").matches(cleanReferralCode)) {
        return "Referral code must contain exactly 8 hexadecimal characters (0-9, A-F)."
    }
    return null
}

@Composable
private fun AuthField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    enabled: Boolean
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
        label = { Text(label) },
        singleLine = true,
        enabled = enabled
    )
}
