package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import android.media.MediaPlayer
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

@Composable
internal fun NativeChatListScreen(
    chats: List<JSONObject>,
    unreadPeople: Int,
    isLoading: Boolean,
    errorMessage: String,
    onRefresh: () -> Unit,
    onOpenChat: (String) -> Unit,
    onBack: () -> Unit
) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(20.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                TextButton(onClick = onBack) { Text("Back") }
                Text("Messages", style = MaterialTheme.typography.headlineSmall)
                TextButton(onClick = onRefresh, enabled = !isLoading) { Text("Refresh") }
            }
            if (unreadPeople > 0) Text("$unreadPeople chats with unread messages", color = MaterialTheme.colorScheme.primary)
            if (isLoading) {
                Spacer(Modifier.height(20.dp))
                CircularProgressIndicator()
            }
            if (errorMessage.isNotBlank()) Text(errorMessage, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 12.dp))
            if (!isLoading && chats.isEmpty() && errorMessage.isBlank()) {
                Text("No conversations to show yet.", modifier = Modifier.padding(vertical = 20.dp))
            }
            LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
                items(chats, key = { it.optString("username") }) { chat ->
                    val username = chat.optString("username")
                    val lastMessage = chat.optString("lastMessage").ifBlank { "Start a conversation" }
                    val unread = chat.optInt("unread")
                    val isOnline = chat.optBoolean("online")
                    Column(
                        Modifier.fillMaxWidth().clickable { if (username.isNotBlank()) onOpenChat(username) }.padding(vertical = 14.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("@$username", style = MaterialTheme.typography.titleMedium)
                            if (unread > 0) Text("$unread", color = MaterialTheme.colorScheme.primary)
                        }
                        Text(lastMessage, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            if (isOnline) "Online" else "Offline",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (isOnline) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        HorizontalDivider(Modifier.padding(top = 12.dp))
                    }
                }
            }
        }
    }
}

@Composable
internal fun NativeConversationScreen(
    receiver: String,
    messages: List<JSONObject>,
    isLoading: Boolean,
    errorMessage: String,
    hasMore: Boolean,
    onLoad: () -> Unit,
    onLoadOlder: () -> Unit,
    onSendText: (String, JSONObject?, (Boolean, String, JSONObject?) -> Unit) -> Unit,
    onPickImage: (JSONObject?) -> Unit,
    isRecordingVoice: Boolean,
    voiceError: String,
    onStartVoice: (JSONObject?) -> Unit,
    onStopVoice: (JSONObject?) -> Unit,
    onReactMessage: (String, String, (Boolean, String, JSONObject?) -> Unit) -> Unit,
    onDeleteMessage: (String, Boolean, (Boolean, String) -> Unit) -> Unit,
    onBack: () -> Unit
) {
    var draft by remember(receiver) { mutableStateOf("") }
    var sending by remember(receiver) { mutableStateOf(false) }
    var sendError by remember(receiver) { mutableStateOf("") }
    var replyTarget by remember(receiver) { mutableStateOf<JSONObject?>(null) }
    var pendingDelete by remember(receiver) { mutableStateOf<Pair<String, Boolean>?>(null) }
    var actionMessage by remember(receiver) { mutableStateOf("") }
    var actionError by remember(receiver) { mutableStateOf(false) }
    var actionBusy by remember(receiver) { mutableStateOf(false) }
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onBack) { Text("Back") }
                Text("@$receiver", style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onLoad, enabled = !isLoading) { Text("Refresh") }
            }
            if (hasMore) TextButton(onClick = onLoadOlder, enabled = !isLoading) { Text("Load older messages") }
            if (isLoading) CircularProgressIndicator()
            if (errorMessage.isNotBlank()) Text(errorMessage, color = MaterialTheme.colorScheme.error)
            if (actionMessage.isNotBlank()) Text(actionMessage, color = if (actionError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), reverseLayout = false) {
                items(messages, key = { it.optString("_id") }) { message ->
                    val sender = message.optString("sender")
                    val mine = sender != receiver
                    val text = when {
                        message.optBoolean("deletedForEveryone") -> "Message deleted"
                        message.optString("text").isNotBlank() -> message.optString("text")
                        message.optString("image").isNotBlank() -> "📷 Photo message"
                        message.optString("voice").isNotBlank() -> "🎤 Voice message"
                        message.optString("file").isNotBlank() -> "📎 File"
                        else -> "Message"
                    }
                    Column(
                        Modifier.fillMaxWidth().padding(vertical = 5.dp),
                        horizontalAlignment = if (mine) Alignment.End else Alignment.Start
                    ) {
                        val rawCreatedAt = message.optString("createdAt")
                        val messageTime = runCatching {
                            val patterns = listOf(
                                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                                "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
                                "yyyy-MM-dd'T'HH:mm:ssXXX"
                            )
                            val date = patterns.firstNotNullOfOrNull { pattern ->
                                runCatching {
                                    SimpleDateFormat(pattern, Locale.US).apply {
                                        timeZone = TimeZone.getTimeZone("UTC")
                                        isLenient = false
                                    }.parse(rawCreatedAt)
                                }.getOrNull()
                            } ?: return@runCatching ""
                            SimpleDateFormat("h:mm a", Locale.getDefault()).format(date)
                        }.getOrDefault("")
                        Text(
                            if (messageTime.isBlank()) (if (mine) "You" else "@$sender")
                            else (if (mine) "You · $messageTime" else "@$sender · $messageTime"),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        val imageUrl = message.optString("image")
                        val safeImageUrl = imageUrl.takeIf { isTrustedChatMediaUrl(it) }
                        val replyText = message.optString("replyText")
                        val replyUser = message.optString("replyUser")
                        val replyImage = message.optString("replyImage")
                        val replyVoice = message.optString("replyVoice")
                        Surface(
                            color = if (mine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                            shape = MaterialTheme.shapes.medium,
                            modifier = Modifier.widthIn(max = 280.dp)
                        ) {
                            Column(Modifier.padding(8.dp)) {
                                if (replyText.isNotBlank() || replyImage.isNotBlank() || replyVoice.isNotBlank()) {
                                    Column(
                                        Modifier.fillMaxWidth().padding(bottom = 6.dp)
                                    ) {
                                        Text(
                                            if (replyUser.isNotBlank()) "Reply to @$replyUser" else "Reply",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            replyText.ifBlank {
                                                if (replyImage.isNotBlank()) "📷 Photo" else "🎤 Voice message"
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            maxLines = 2
                                        )
                                    }
                                }
                                if (safeImageUrl != null && !message.optBoolean("deletedForEveryone")) {
                                    AsyncImage(
                                        model = safeImageUrl,
                                        contentDescription = "Chat photo",
                                        modifier = Modifier.fillMaxWidth().height(190.dp)
                                    )
                                    if (message.optString("text").isNotBlank()) {
                                        Text(message.optString("text"), Modifier.padding(top = 6.dp))
                                    }
                                } else {
                                    Text(text, Modifier.padding(horizontal = 4.dp, vertical = 3.dp))
                                }
                            }
                        }
                        val voiceUrl = message.optString("voice")
                        if (voiceUrl.isNotBlank() && !message.optBoolean("deletedForEveryone")) {
                            NativeVoicePlayback(url = voiceUrl)
                        }
                        if (mine && !message.optBoolean("deletedForEveryone")) {
                            val deliveryLabel = when {
                                message.optBoolean("seen") -> "Seen"
                                message.optBoolean("delivered") -> "Delivered"
                                else -> "Sent"
                            }
                            Text(
                                deliveryLabel,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 2.dp)
                            )
                        }
                        val reactions = message.optJSONArray("reactions")
                        if (reactions != null && reactions.length() > 0) {
                            val summary = (0 until reactions.length()).mapNotNull { index ->
                                reactions.optJSONObject(index)?.optString("emoji")?.takeIf { it.isNotBlank() }
                            }.distinct().joinToString(" ")
                            if (summary.isNotBlank()) {
                                Text(summary, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 3.dp))
                            }
                        }
                        if (!message.optBoolean("deletedForEveryone")) {
                            Row {
                                listOf("👍", "❤️", "😂", "😮", "😢").forEach { emoji ->
                                    TextButton(
                                        enabled = !actionBusy,
                                        onClick = {
                                            val messageId = message.optString("_id")
                                            if (messageId.isNotBlank()) {
                                                actionBusy = true
                                                actionMessage = ""
                                                onReactMessage(messageId, emoji) { success, error, _ ->
                                                    actionBusy = false
                                                    actionError = !success
                                                    actionMessage = if (success) "Reaction updated." else error.ifBlank { "Reaction could not be saved." }
                                                }
                                            }
                                        }
                                    ) { Text(emoji) }
                                }
                            }
                        }
                        if (!message.optBoolean("deletedForEveryone")) {
                            TextButton(onClick = { replyTarget = message }, enabled = !actionBusy) { Text("Reply") }
                            Row {
                                TextButton(onClick = {
                                    val messageId = message.optString("_id")
                                    if (messageId.isNotBlank()) pendingDelete = messageId to false
                                }, enabled = !actionBusy) { Text("Delete for me") }
                                if (mine) {
                                    TextButton(onClick = {
                                        val messageId = message.optString("_id")
                                        if (messageId.isNotBlank()) pendingDelete = messageId to true
                                    }, enabled = !actionBusy) { Text("Delete for everyone") }
                                }
                            }
                        }
                    }
                }
            }
            if (pendingDelete != null) {
                val deleteRequest = pendingDelete!!
                AlertDialog(
                    onDismissRequest = { if (!actionBusy) pendingDelete = null },
                    title = { Text(if (deleteRequest.second) "Delete for everyone?" else "Delete for me?") },
                    text = {
                        Text(
                            if (deleteRequest.second)
                                "This removes the message for everyone in this conversation. This action cannot be undone."
                            else
                                "This removes the message from your view. Other participants may still see it."
                        )
                    },
                    confirmButton = {
                        TextButton(
                            enabled = !actionBusy,
                            onClick = {
                                actionBusy = true
                                actionMessage = ""
                                onDeleteMessage(deleteRequest.first, deleteRequest.second) { success, error ->
                                    actionBusy = false
                                    actionError = !success
                                    actionMessage = if (success) "Message deleted." else error.ifBlank { "Message could not be deleted." }
                                    if (success) pendingDelete = null
                                }
                            }
                        ) { Text(if (actionBusy) "Working…" else "Delete") }
                    },
                    dismissButton = {
                        TextButton(enabled = !actionBusy, onClick = { pendingDelete = null }) { Text("Cancel") }
                    }
                )
            }
            if (replyTarget != null) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    val quoted = replyTarget!!
                    Text(
                        "Replying to @${quoted.optString("sender")}: ${quoted.optString("text").ifBlank { "Media message" }}",
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                    TextButton(onClick = { replyTarget = null }, enabled = !isRecordingVoice) { Text("Cancel") }
                }
            }
            if (voiceError.isNotBlank()) {
                Text(voiceError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            if (sendError.isNotBlank()) {
                Text(sendError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { onPickImage(replyTarget) }, enabled = !sending && !isRecordingVoice) { Text("Photo") }
                TextButton(
                    onClick = if (isRecordingVoice) ({ onStopVoice(replyTarget) }) else ({ onStartVoice(replyTarget) }),
                    enabled = !sending
                ) {
                    Text(if (isRecordingVoice) "Stop & send" else "Voice")
                }
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it; sendError = "" },
                    modifier = Modifier.weight(1f),
                    label = { Text("Message") },
                    enabled = !sending,
                    maxLines = 4
                )
                TextButton(
                    onClick = {
                        val outgoing = draft.trim()
                        if (outgoing.isNotEmpty() && !sending) {
                            sending = true
                            sendError = ""
                            onSendText(outgoing, replyTarget) { success, error, sentMessage ->
                                sending = false
                                if (success && sentMessage != null) {
                                    draft = ""
                                    replyTarget = null
                                } else if (error.isNotBlank()) {
                                    sendError = error
                                }
                            }
                        }
                    },
                    enabled = !sending && draft.isNotBlank()
                ) {
                    if (sending) CircularProgressIndicator()
                    else Text("Send")
                }
            }
            Text(
                "Text, photos, replies, reactions, voice recording and voice playback are available. Voice messages are limited to 2 minutes and 10 MB.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp)
            )
        }
    }
}


internal fun isTrustedChatMediaUrl(value: String): Boolean {
    return runCatching {
        val uri = java.net.URI(value)
        val host = uri.host?.lowercase().orEmpty()
        uri.scheme.equals("https", ignoreCase = true) &&
            (host == "res.cloudinary.com" || host == "backblazeb2.com" || host.endsWith(".backblazeb2.com")) &&
            uri.userInfo == null &&
            uri.fragment == null &&
            (uri.port == -1 || uri.port == 443)
    }.getOrDefault(false)
}


@Composable
internal fun NativeVoicePlayback(url: String) {
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    var isPlaying by remember { mutableStateOf(false) }
    var isLoading by remember { mutableStateOf(false) }
    var playbackError by remember { mutableStateOf(false) }

    // Re-key when the MediaPlayer instance changes so disposal always owns
    // the exact player created for this message, not a stale/null composition.
    DisposableEffect(url, player) {
        val activePlayer = player
        onDispose {
            activePlayer?.let { active ->
                // Detach callbacks before release so a late platform callback
                // cannot update state after this message leaves composition.
                runCatching { active.setOnPreparedListener(null) }
                runCatching { active.setOnCompletionListener(null) }
                runCatching { active.setOnErrorListener(null) }
                runCatching { active.release() }
            }
        }
    }

    TextButton(
        onClick = {
            if (isLoading) return@TextButton
            val current = player
            if (current != null && isPlaying) {
                runCatching { current.pause() }
                    .onSuccess { isPlaying = false }
                    .onFailure { playbackError = true }
            } else if (current != null) {
                runCatching { current.start() }
                    .onSuccess { isPlaying = true; playbackError = false }
                    .onFailure { playbackError = true }
            } else if (isTrustedChatMediaUrl(url)) {
                val next = MediaPlayer()
                player = next
                isLoading = true
                playbackError = false
                runCatching {
                    next.setDataSource(url)
                    next.setOnPreparedListener {
                        isLoading = false
                        isPlaying = true
                        it.start()
                    }
                    next.setOnCompletionListener {
                        isPlaying = false
                        runCatching { it.seekTo(0) }
                    }
                    next.setOnErrorListener { _, _, _ ->
                        isLoading = false
                        isPlaying = false
                        runCatching { next.release() }
                        player = null
                        playbackError = true
                        true
                    }
                    next.prepareAsync()
                }.onFailure {
                    isLoading = false
                    runCatching { next.release() }
                    player = null
                    playbackError = true
                }
            }
        },
        enabled = !isLoading && isTrustedChatMediaUrl(url)
    ) {
        Text(when {
            isLoading -> "Loading voice…"
            isPlaying -> "Pause voice"
            playbackError -> "Retry voice"
            else -> "Play voice"
        })
    }
    if (playbackError) {
        Text("Voice message could not be played. Check your connection and try again.", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }
}
