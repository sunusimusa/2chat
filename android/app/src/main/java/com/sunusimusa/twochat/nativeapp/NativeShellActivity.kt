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
 * Native authentication foundation for the gradual 2Chat migration.
 * This Activity is not the launcher; the production WebView remains unchanged.
 */
class NativeShellActivity : ComponentActivity() {
    private val nativeShellViewModel: NativeShellViewModel by viewModels()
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
        var profileRefreshing by mutableStateOf(false)
        var profileError by mutableStateOf("")
        var profileSaving by mutableStateOf(false)
        var profileSaveMessage by mutableStateOf("")
        var profileImageUploading by mutableStateOf(false)
        var profileImageMessage by mutableStateOf("")
        var profileRequestId = 0L
        var nativeNotifications by mutableStateOf<List<JSONObject>>(emptyList())
        var notificationsLoading by mutableStateOf(false)
        var notificationsError by mutableStateOf("")
        var notificationsRequestId = 0L
        var shortVideos by mutableStateOf<List<JSONObject>>(emptyList())
        var shortLoading by mutableStateOf(false)
        var shortError by mutableStateOf("")
        var shortSavedVideoIds by mutableStateOf<Set<String>>(emptySet())
        var pendingShortVideoUri by mutableStateOf<Uri?>(null)
        var isUploadingShort by mutableStateOf(false)
        var shortRequestId = 0L
        var groupItems by mutableStateOf<List<JSONObject>>(emptyList())
        var groupLoading by mutableStateOf(false)
        var groupError by mutableStateOf("")
        var groupListRequestId = 0L
        var selectedGroup by mutableStateOf<JSONObject?>(null)
        var groupMessages by mutableStateOf<List<JSONObject>>(emptyList())
        var groupConversationLoading by mutableStateOf(false)
        var groupHasMore by mutableStateOf(false)
        var groupHistoryCursor by mutableStateOf<String?>(null)
        var groupOlderLoading by mutableStateOf(false)
        var groupMessageSending by mutableStateOf(false)
        var groupConversationError by mutableStateOf("")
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
        var chatItems by mutableStateOf<List<JSONObject>>(emptyList())
        var chatUnreadPeople by mutableStateOf(0)
        var chatLoading by mutableStateOf(false)
        var chatError by mutableStateOf("")
        var conversationMessages by mutableStateOf<List<JSONObject>>(emptyList())
        var conversationLoading by mutableStateOf(false)
        var conversationError by mutableStateOf("")
        var conversationHasMore by mutableStateOf(false)
        var conversationCursor by mutableStateOf<String?>(null)
        var conversationRequestId = 0L
        var chatListRequestId = 0L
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
            groupLoading = true
            groupError = ""
            val requestId = ++groupListRequestId
            executeNetwork {
                val result = NativeAuthApi.getMyGroups(token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && requestId == groupListRequestId) {
                        groupLoading = false
                        if (result.success) groupItems = result.groups
                        else groupError = result.message
                    }
                }
            }
        }

        fun refreshNativeProfile() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            profileRefreshing = true
            profileError = ""
            val requestId = ++profileRequestId
            executeNetwork {
                val result = NativeAuthApi.getMyProfile(username, token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && requestId == profileRequestId && nativeShellViewModel.destination == NativeTopLevelDestination.Profile) {
                        profileRefreshing = false
                        if (result.success && result.user != null) signedInProfile = result.user
                        else profileError = result.message
                    }
                }
            }
        }

        fun loadNativeNotifications() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            notificationsLoading = true
            notificationsError = ""
            val requestId = ++notificationsRequestId
            executeNetwork {
                val result = NativeAuthApi.getNotifications(username, token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && requestId == notificationsRequestId && nativeShellViewModel.destination == NativeTopLevelDestination.Notifications) {
                        notificationsLoading = false
                        if (result.success) nativeNotifications = result.notifications
                        else notificationsError = result.message
                    }
                }
            }
        }

        fun loadShorts() {
            val token = sessionToken ?: return
            shortLoading = true
            shortError = ""
            val requestId = ++shortRequestId
            executeNetwork {
                val result = NativeAuthApi.getShorts(token)
                val savedIds = NativeAuthApi.getSavedShortIds(token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && requestId == shortRequestId && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) {
                        shortLoading = false
                        if (result.success) {
                            shortVideos = result.videos
                            shortSavedVideoIds = savedIds
                        } else shortError = result.message
                    }
                }
            }
        }

        fun loadGroupConversation(groupId: String) {
            val token = sessionToken ?: return
            groupConversationLoading = true
            groupConversationError = ""
            val requestId = ++groupConversationRequestId
            executeNetwork {
                val result = NativeAuthApi.getGroupMessages(groupId, token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed &&
                        selectedGroup?.optString("_id") == groupId &&
                        requestId == groupConversationRequestId
                    ) {
                        groupConversationLoading = false
                        if (result.success) {
                            groupMessages = result.messages
                            groupHasMore = result.hasMore
                            groupHistoryCursor = result.nextCursor
                        } else groupConversationError = result.message
                    }
                }
            }
        }

        fun loadOlderGroupMessages(groupId: String) {
            val token = sessionToken ?: return
            val cursor = groupHistoryCursor ?: return
            if (groupOlderLoading || !groupHasMore) return
            groupOlderLoading = true
            groupConversationError = ""
            val requestId = groupConversationRequestId
            executeNetwork {
                val result = NativeAuthApi.getGroupMessages(groupId, token, cursor)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed &&
                        selectedGroup?.optString("_id") == groupId &&
                        requestId == groupConversationRequestId
                    ) {
                        groupOlderLoading = false
                        if (result.success) {
                            val existingIds = groupMessages.map { it.optString("_id") }.toSet()
                            val older = result.messages.filter { it.optString("_id") !in existingIds }
                            groupMessages = older + groupMessages
                            groupHasMore = result.hasMore
                            groupHistoryCursor = result.nextCursor
                        } else {
                            groupConversationError = result.message
                        }
                    }
                }
            }
        }

        fun loadChatList() {
            val token = sessionToken ?: return
            val username = signedInUsername ?: return
            chatLoading = true
            chatError = ""
            val requestId = ++chatListRequestId
            executeNetwork {
                val result = NativeAuthApi.getChats(username, token)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && requestId == chatListRequestId) {
                        chatLoading = false
                        if (result.success) {
                            chatItems = result.chats
                            chatUnreadPeople = result.unreadPeople
                        } else chatError = result.message
                    }
                }
            }
        }

        fun uploadProfilePhoto(uri: Uri?, isCover: Boolean) {
            if (uri == null) return
            val token = sessionToken
            if (token.isNullOrBlank() || nativeShellViewModel.destination != NativeTopLevelDestination.Profile || profileImageUploading) return
            profileImageUploading = true
            profileImageMessage = ""
            executeNetwork {
                val result = runCatching {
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
                    NativeAuthApi.uploadProfileImage(isCover, bytes, mimeType, "2chat-profile.$extension", token)
                }.getOrElse { error ->
                    NativeActionResult(error.message ?: "Profile image upload failed.", false, -1)
                }
                mainHandler.post {
                    if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Profile && sessionToken == token) {
                        profileImageUploading = false
                        profileImageMessage = if (result.success) "Profile image updated successfully." else result.message
                        if (result.success) refreshNativeProfile()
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
                                conversationMessages = conversationMessages + uploadResult.message
                                loadChatList()
                            } else {
                                conversationError = uploadResult.error
                            }
                        }
                    }
                }
            }
        }

        val shortVideoPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) {
                pendingShortVideoUri = uri
                shortError = ""
            }
        }

        val groupImagePicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null && selectedGroup?.optString("_id") == groupPendingImageId) {
                groupPendingImageUri = uri
                groupConversationError = ""
            } else {
                groupPendingImageUri = null
                groupPendingImageId = null
            }
        }

        fun loadConversation(receiver: String, before: String? = null) {
            val token = sessionToken ?: return
            conversationLoading = true
            conversationError = ""
            val requestId = ++conversationRequestId
            executeNetwork {
                val result = NativeAuthApi.getMessages(receiver, token, 30, before)
                mainHandler.post {
                    if (!isFinishing && !isDestroyed &&
                        selectedChatReceiver == receiver && requestId == conversationRequestId
                    ) {
                        conversationLoading = false
                        if (result.success) {
                            // The chat endpoint marks incoming messages as seen before it responds.
                            // Reflect that server-side change immediately in the native message list.
                            val visibleMessages = result.messages.map { message ->
                                if (message.optString("sender") == receiver) {
                                    runCatching { JSONObject(message.toString()).put("seen", true) }.getOrDefault(message)
                                } else {
                                    message
                                }
                            }
                            // The backend marks every incoming message in this conversation as seen,
                            // not only the page returned by this request. Keep already loaded pages in sync.
                            val previouslyLoaded = conversationMessages.map { message ->
                                if (message.optString("sender") == receiver) {
                                    runCatching { JSONObject(message.toString()).put("seen", true) }.getOrDefault(message)
                                } else {
                                    message
                                }
                            }
                            val combinedMessages = if (before == null) visibleMessages else visibleMessages + previouslyLoaded
                            // Cursor pages should not overlap, but de-duplicate defensively by Mongo message ID.
                            conversationMessages = combinedMessages.distinctBy { it.optString("_id") }
                            conversationHasMore = result.hasMore
                            conversationCursor = result.nextCursor
                        } else conversationError = result.message
                    }
                }
            }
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
                            conversationMessages = conversationMessages + result.message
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
                                        groupMessages = groupMessages + result.message
                                        groupVoiceError = ""
                                        groupConversationError = ""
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
                                                            conversationMessages = emptyList()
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
                                                            groupMessages = emptyList()
                                                            groupHasMore = false
                                                            groupHistoryCursor = null
                                                            groupOlderLoading = false
                                                            groupConversationError = ""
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
                            messages = conversationMessages,
                            isLoading = conversationLoading,
                            errorMessage = conversationError,
                            hasMore = conversationHasMore,
                            onLoad = { loadConversation(selectedChatReceiver!!) },
                            onLoadOlder = {
                                val receiver = selectedChatReceiver!!
                                val cursor = conversationCursor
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
                                                    conversationMessages = conversationMessages + result.message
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
                                                    conversationMessages = conversationMessages.map { existing ->
                                                        if (existing.optString("_id") == messageId) result.message else existing
                                                    }
                                                    onResult(true, "", result.message)
                                                } else {
                                                    conversationError = result.error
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
                                                        conversationMessages = conversationMessages.map { existing ->
                                                            if (existing.optString("_id") == messageId) {
                                                                runCatching {
                                                                    JSONObject(existing.toString())
                                                                        .put("deletedForEveryone", true)
                                                                        .put("text", "")
                                                                        .put("image", "")
                                                                        .put("voice", "")
                                                                        .put("reactions", org.json.JSONArray())
                                                                }.getOrDefault(existing)
                                                            } else existing
                                                        }
                                                    } else {
                                                        conversationMessages = conversationMessages.filterNot {
                                                            it.optString("_id") == messageId
                                                        }
                                                    }
                                                    loadChatList()
                                                    onResult(true, result.message)
                                                } else {
                                                    conversationError = result.message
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
                                conversationMessages = emptyList()
                                nativeShellViewModel.navigateTo(NativeTopLevelDestination.ChatList)
                                // Opening a conversation marks incoming messages as seen.
                                // Refresh the list so unread badges reflect the server state.
                                loadChatList()
                            }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.ChatList) {
                        NativeChatListScreen(
                            chats = chatItems,
                            unreadPeople = chatUnreadPeople,
                            isLoading = chatLoading,
                            errorMessage = chatError,
                            onRefresh = { loadChatList() },
                            onOpenChat = { receiver ->
                                pendingImageReply = null
                                pendingVoiceReply = null
                                voiceError = ""
                                conversationRequestId++
                                selectedChatReceiver = receiver
                                conversationMessages = emptyList()
                                conversationHasMore = false
                                conversationCursor = null
                                loadConversation(receiver)
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Profile) {
                        NativeProfileScreen(
                            username = usernameNow,
                            profile = signedInProfile,
                            isRefreshing = profileRefreshing,
                            isSaving = profileSaving,
                            errorMessage = profileError,
                            saveMessage = profileSaveMessage,
                            isUploadingImage = profileImageUploading,
                            imageMessage = profileImageMessage,
                            onRefresh = { refreshNativeProfile() },
                            onSave = { editedUsername, editedBio ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) {
                                    profileSaveMessage = "Your session expired. Please sign in again."
                                } else {
                                    profileSaving = true
                                    profileSaveMessage = ""
                                    executeNetwork {
                                        val result = NativeAuthApi.updateMyProfile(editedUsername, editedBio, token)
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Profile) {
                                                profileSaving = false
                                                profileSaveMessage = if (result.success) "Profile updated successfully." else result.message
                                                if (result.success) {
                                                    signedInUsername = editedUsername
                                                    refreshNativeProfile()
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                            onPickAvatar = { avatarPicker.launch("image/*") },
                            onPickCover = { coverPicker.launch("image/*") },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Notifications) {
                        NativeNotificationsScreen(
                            notifications = nativeNotifications,
                            isLoading = notificationsLoading,
                            errorMessage = notificationsError,
                            onRefresh = { loadNativeNotifications() },
                            onOpenNotification = { notification ->
                                val token = sessionToken
                                val id = notification.optString("_id")
                                if (!token.isNullOrBlank() && id.isNotBlank()) {
                                    executeNetwork {
                                        val result = NativeAuthApi.markNotificationRead(id, token)
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Notifications) {
                                                if (result.success) {
                                                    nativeNotifications = nativeNotifications.map { item ->
                                                        if (item.optString("_id") == id) JSONObject(item.toString()).put("read", true) else item
                                                    }
                                                } else notificationsError = result.message
                                            }
                                        }
                                    }
                                }
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) {
                        NativeShortsScreen(
                            videos = shortVideos,
                            username = usernameNow,
                            isLoading = shortLoading,
                            errorMessage = shortError,
                            savedVideoIds = shortSavedVideoIds,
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
                                    executeNetwork {
                                        val result = runCatching {
                                            val mimeType = contentResolver.getType(uri)?.lowercase()
                                                ?: "video/mp4"
                                            require(mimeType.startsWith("video/")) { "Choose a valid video file." }
                                            val extension = when (mimeType) {
                                                "video/quicktime" -> "mov"
                                                "video/webm" -> "webm"
                                                "video/3gpp" -> "3gp"
                                                else -> "mp4"
                                            }
                                            val input = contentResolver.openInputStream(uri)
                                                ?: throw IllegalStateException("Could not read the selected video.")
                                            input.use {
                                                NativeAuthApi.uploadShortVideo(
                                                    it, mimeType, "2chat-short.$extension", caption, hashtags, token
                                                )
                                            }
                                        }.getOrElse { error ->
                                            NativeShortUploadResult(null, error.message ?: "Short upload failed.", false, -1)
                                        }
                                        mainHandler.post {
                                            if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts && requestId == shortRequestId) {
                                                isUploadingShort = false
                                                if (result.success && result.video != null) {
                                                    shortVideos = listOf(result.video) + shortVideos
                                                    shortError = ""
                                                    onResult(true, result.message)
                                                    loadShorts()
                                                } else onResult(false, result.message)
                                            } else onResult(false, "Shorts screen changed before upload completed.")
                                        }
                                    }
                                }
                            },
                            onRefresh = { loadShorts() },
                            onView = { videoId ->
                                val token = sessionToken
                                if (!token.isNullOrBlank()) executeNetwork { NativeAuthApi.viewShort(videoId, token) }
                            },
                            onLike = { videoId, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else executeNetwork {
                                    val result = NativeAuthApi.likeShort(videoId, token)
                                    mainHandler.post { if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message) }
                                }
                            },
                            onComment = { videoId, text, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else executeNetwork {
                                    val result = NativeAuthApi.commentShort(videoId, text, token)
                                    mainHandler.post { if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message) }
                                }
                            },
                            onSave = { videoId, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else executeNetwork {
                                    val result = NativeAuthApi.saveShort(videoId, token)
                                    mainHandler.post { if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message) }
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
                                if (!token.isNullOrBlank()) executeNetwork { NativeAuthApi.shareShort(videoId, token) }
                            },
                            onFollow = { creator, onResult ->
                                val token = sessionToken
                                if (token.isNullOrBlank()) onResult(false, "Your session has expired. Sign in again.")
                                else executeNetwork {
                                    val result = NativeAuthApi.followShortCreator(creator, token)
                                    mainHandler.post { if (!isFinishing && !isDestroyed && nativeShellViewModel.destination == NativeTopLevelDestination.Shorts) onResult(result.success, result.message) }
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
                            messages = groupMessages,
                            isLoading = groupConversationLoading,
                            hasOlderMessages = groupHasMore,
                            isLoadingOlder = groupOlderLoading,
                            isSending = groupMessageSending,
                            errorMessage = groupConversationError,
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
                                                    groupMessages = groupMessages + result.message
                                                    groupConversationError = ""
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
                                                    groupMessages = groupMessages + result.message
                                                    groupConversationError = ""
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
                                groupMessages = emptyList()
                                groupHasMore = false
                                groupHistoryCursor = null
                                groupOlderLoading = false
                                groupConversationError = ""
                                loadMyGroups()
                            }
                        )
                    } else if (usernameNow != null && nativeShellViewModel.destination == NativeTopLevelDestination.GroupList) {
                        NativeGroupListScreen(
                            groups = groupItems,
                            isLoading = groupLoading,
                            errorMessage = groupError,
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
                                groupMessages = emptyList()
                                groupConversationError = ""
                                loadGroupConversation(group.optString("_id"))
                            },
                            onBack = { nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home) }
                        )
                    } else if (usernameNow != null) {
                        NativeHomeScreen(username = usernameNow, profile = signedInProfile, onOpenChats = {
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
                            chatListRequestId++
                            groupListRequestId++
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
                            sessionToken?.let(::enqueueFcmTokenCleanup)
                            NativeSessionStore.clear(applicationContext)
                            pendingFcmToken.clear()
                            pendingImageReply = null
                            pendingVoiceReply = null
                            sessionToken = null
                            signedInUsername = null
                            signedInProfile = null
                            nativeShellViewModel.navigateTo(NativeTopLevelDestination.Home)
                            profileRequestId++
                            profileRefreshing = false
                            profileError = ""
                            notificationsRequestId++
                            nativeNotifications = emptyList()
                            notificationsLoading = false
                            notificationsError = ""
                            shortRequestId++
                            shortVideos = emptyList()
                            shortSavedVideoIds = emptySet()
                            pendingShortVideoUri = null
                            isUploadingShort = false
                            shortLoading = false
                            shortError = ""
                            selectedChatReceiver = null
                            chatItems = emptyList()
                            chatUnreadPeople = 0
                            chatLoading = false
                            chatError = ""
                            conversationMessages = emptyList()
                            conversationLoading = false
                            conversationError = ""
                            conversationHasMore = false
                            conversationCursor = null
                            groupItems = emptyList()
                            groupLoading = false
                            groupError = ""
                            selectedGroup = null
                            groupMessages = emptyList()
                            groupConversationLoading = false
                            groupHasMore = false
                            groupHistoryCursor = null
                            groupOlderLoading = false
                            groupMessageSending = false
                            groupConversationError = ""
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
        nativeFcmTokensByAuth.getOrPut(authToken) { linkedSetOf() }.add(pushToken)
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
    onRegister: (List<String>, (NativeLoginResult) -> Unit) -> Unit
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
            text = if (isRegisterMode) "Create your account" else "Welcome back",
            modifier = Modifier.padding(top = 8.dp),
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.SemiBold
        )
        Text(
            text = if (isRegisterMode) "Join 2Chat and connect with people." else "Sign in to continue to your account.",
            modifier = Modifier.padding(top = 6.dp, bottom = 24.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        if (isRegisterMode) {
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
        } else {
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

        Spacer(modifier = Modifier.height(18.dp))

        Button(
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

        if (statusMessage.isNotBlank()) {
            Text(
                text = statusMessage,
                modifier = Modifier.padding(top = 16.dp),
                color = if (operationSucceeded) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium
            )
        }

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
