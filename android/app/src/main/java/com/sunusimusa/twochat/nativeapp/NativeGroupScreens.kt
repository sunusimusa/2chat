package com.sunusimusa.twochat.nativeapp

import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import org.json.JSONObject

@Composable
internal fun NativeGroupListScreen(
    groups: List<JSONObject>,
    isLoading: Boolean,
    errorMessage: String,
    onRefresh: () -> Unit,
    onOpenGroup: (JSONObject) -> Unit,
    onBack: () -> Unit
) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(20.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = onBack) { Text("Back") }
                Text("Your groups", style = MaterialTheme.typography.headlineSmall)
                TextButton(onClick = onRefresh, enabled = !isLoading) { Text("Refresh") }
            }
            Text(
                "Only groups you belong to are shown here.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(bottom = 12.dp)
            )
            if (isLoading) {
                Spacer(Modifier.height(12.dp))
                CircularProgressIndicator()
            }
            if (errorMessage.isNotBlank()) {
                Text(errorMessage, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 12.dp))
            }
            if (!isLoading && groups.isEmpty() && errorMessage.isBlank()) {
                Text("You have not joined any groups yet.", modifier = Modifier.padding(vertical = 20.dp))
            }
            LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
                items(groups, key = { it.optString("_id") }) { group ->
                    Column(
                        Modifier.fillMaxWidth().clickable { onOpenGroup(group) }.padding(vertical = 14.dp)
                    ) {
                        Text(group.optString("name").ifBlank { "Unnamed group" }, style = MaterialTheme.typography.titleMedium)
                        val description = group.optString("description")
                        if (description.isNotBlank() && description != "null") {
                            Text(description, style = MaterialTheme.typography.bodyMedium)
                        }
                        val count = group.optInt("memberCount")
                        val privacy = group.optString("privacy").ifBlank { "public" }
                        Text(
                            "$count members • $privacy",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        val lastMessage = group.optString("lastMessage").ifBlank {
                            when {
                                group.optString("lastMessage").contains("Photo") -> "📷 Photo"
                                group.optString("lastMessage").contains("Voice") -> "🎤 Voice message"
                                else -> ""
                            }
                        }
                        if (lastMessage.isNotBlank() && lastMessage != "null") {
                            Text("Latest: $lastMessage", style = MaterialTheme.typography.bodySmall)
                        }
                        Text("Open group", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        HorizontalDivider(Modifier.padding(top = 12.dp))
                    }
                }
            }
        }
    }
}

@Composable
internal fun NativeGroupConversationScreen(
    group: JSONObject,
    messages: List<JSONObject>,
    isLoading: Boolean,
    hasOlderMessages: Boolean,
    isLoadingOlder: Boolean,
    isSending: Boolean,
    errorMessage: String,
    pendingImageUri: Uri?,
    isRecordingVoice: Boolean,
    voiceError: String,
    onRefresh: () -> Unit,
    onLoadOlder: () -> Unit,
    onPickImage: () -> Unit,
    onCancelImage: () -> Unit,
    onSendImage: (Uri, (Boolean, String, JSONObject?) -> Unit) -> Unit,
    onStartVoice: () -> Unit,
    onStopVoice: () -> Unit,
    onSendText: (String, (Boolean, String, JSONObject?) -> Unit) -> Unit,
    onBack: () -> Unit
) {
    var draft by remember(group.optString("_id")) { mutableStateOf("") }
    var sendError by remember(group.optString("_id")) { mutableStateOf("") }
    var imageSending by remember(group.optString("_id")) { mutableStateOf(false) }
    val messageListState = rememberLazyListState()
    var pendingScrollAnchor by remember(group.optString("_id")) {
        mutableStateOf<Triple<Int, Int, Int>?>(null)
    }
    LaunchedEffect(messages.size, isLoadingOlder) {
        val anchor = pendingScrollAnchor
        if (anchor != null && !isLoadingOlder) {
            if (messages.size > anchor.first) {
                val insertedCount = messages.size - anchor.first
                val targetIndex = (anchor.second + insertedCount).coerceAtMost(messages.lastIndex)
                if (targetIndex >= 0) messageListState.scrollToItem(targetIndex, anchor.third)
            }
            pendingScrollAnchor = null
        }
    }
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = onBack) { Text("Back") }
                Text(group.optString("name").ifBlank { "Group" }, style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onRefresh, enabled = !isLoading) { Text("Refresh") }
            }
            if (isLoading && messages.isEmpty()) {
                Spacer(Modifier.height(12.dp))
                CircularProgressIndicator()
            }
            if (errorMessage.isNotBlank()) {
                Text(errorMessage, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 8.dp))
            }
            if (sendError.isNotBlank()) {
                Text(sendError, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 4.dp))
            }
            if (hasOlderMessages || isLoadingOlder) {
                TextButton(
                    onClick = {
                        if (!isLoadingOlder && messages.isNotEmpty()) {
                            pendingScrollAnchor = Triple(
                                messages.size,
                                messageListState.firstVisibleItemIndex,
                                messageListState.firstVisibleItemScrollOffset
                            )
                            onLoadOlder()
                        }
                    },
                    enabled = !isLoadingOlder,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    if (isLoadingOlder) CircularProgressIndicator()
                    else Text("Load older messages")
                }
            }
            LazyColumn(
                state = messageListState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                reverseLayout = false
            ) {
                items(messages, key = { it.optString("_id") }) { message ->
                    val sender = message.optString("sender").ifBlank { "Unknown" }
                    val deleted = message.optBoolean("deletedForEveryone") || message.optBoolean("deleted")
                    val text = message.optString("text")
                    val imageUrl = message.optString("image")
                    val voiceUrl = message.optString("voice")
                    Column(Modifier.fillMaxWidth().padding(vertical = 7.dp)) {
                        Text(sender, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        if (deleted) {
                            Text("This message was deleted.", style = MaterialTheme.typography.bodyLarge)
                        } else {
                            if (text.isNotBlank()) Text(text, style = MaterialTheme.typography.bodyLarge)
                            if (imageUrl.isNotBlank()) {
                                if (isTrustedChatMediaUrl(imageUrl)) {
                                    AsyncImage(
                                        model = imageUrl,
                                        contentDescription = "Group photo",
                                        modifier = Modifier.fillMaxWidth().widthIn(max = 320.dp).height(210.dp),
                                        contentScale = ContentScale.Crop
                                    )
                                } else {
                                    Text("Photo unavailable: untrusted media URL.", color = MaterialTheme.colorScheme.error)
                                }
                            }
                            if (voiceUrl.isNotBlank()) {
                                if (isTrustedChatMediaUrl(voiceUrl)) NativeVoicePlayback(voiceUrl)
                                else Text("Voice message unavailable: untrusted media URL.", color = MaterialTheme.colorScheme.error)
                                val duration = message.optInt("voiceDuration")
                                if (duration > 0) Text("$duration sec", style = MaterialTheme.typography.labelSmall)
                            }
                            if (text.isBlank() && imageUrl.isBlank() && voiceUrl.isBlank()) {
                                Text("Message content unavailable.", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        Text(message.optString("createdAt"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        HorizontalDivider(Modifier.padding(top = 8.dp))
                    }
                }
            }
            if (pendingImageUri != null) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    AsyncImage(
                        model = pendingImageUri,
                        contentDescription = "Selected group photo preview",
                        modifier = Modifier.weight(1f).height(110.dp),
                        contentScale = ContentScale.Fit
                    )
                    TextButton(onClick = onCancelImage, enabled = !imageSending && !isSending) { Text("Cancel") }
                    Button(
                        onClick = {
                            if (!imageSending && !isSending) {
                                imageSending = true
                                onSendImage(pendingImageUri) { success, message, _ ->
                                    imageSending = false
                                    if (success) onCancelImage() else sendError = message
                                }
                            }
                        },
                        enabled = !imageSending && !isSending
                    ) {
                        if (imageSending) CircularProgressIndicator() else Text("Send photo")
                    }
                }
            }
            if (voiceError.isNotBlank()) {
                Text(voiceError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                TextButton(
                    onClick = onPickImage,
                    enabled = !isSending && !imageSending && !isRecordingVoice && pendingImageUri == null
                ) { Text("Photo") }
                TextButton(
                    onClick = if (isRecordingVoice) onStopVoice else onStartVoice,
                    enabled = !isSending && !imageSending && pendingImageUri == null
                ) {
                    Text(if (isRecordingVoice) "Stop & send" else "Voice")
                }
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it; sendError = "" },
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Message your group") },
                    enabled = !isSending && !imageSending && !isRecordingVoice,
                    maxLines = 4
                )
                Button(
                    onClick = {
                        val value = draft.trim()
                        if (value.isNotEmpty() && !isSending) {
                            onSendText(value) { success, message, _ ->
                                if (success) draft = "" else sendError = message
                            }
                        }
                    },
                    enabled = draft.isNotBlank() && !isSending && !imageSending && !isRecordingVoice,
                    modifier = Modifier.padding(start = 8.dp)
                ) {
                    if (isSending) CircularProgressIndicator() else Text("Send")
                }
            }
            Text(
                "Text, photos and voice messages are supported. Photos can be previewed before sending; voice is limited to 2 minutes and 10 MB.",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 8.dp)
            )
        }
    }
}
