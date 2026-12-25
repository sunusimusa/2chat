package com.sunusimusa.twochat.nativeapp

import android.net.Uri
import android.widget.VideoView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import org.json.JSONObject

@Composable
internal fun NativeStatusScreen(
    state: NativeStatusUiState,
    username: String,
    onRefresh: () -> Unit,
    onPublishText: (String, String) -> Unit,
    onPickMedia: () -> Unit,
    onOpenStatus: (JSONObject) -> Unit,
    onBack: () -> Unit
) {
    var draft by remember { mutableStateOf("") }
    var selectedBackground by remember { mutableStateOf(0) }
    var activeStatuses by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
    var activeStatusIndex by remember { mutableStateOf(0) }
    androidx.compose.runtime.LaunchedEffect(state.message) {
        if (state.message == "Status published.") draft = ""
    }
    val backgrounds = remember {
        listOf(
            "linear-gradient(135deg,#1877f2,#6546d9)",
            "linear-gradient(135deg,#087f8c,#20b486)",
            "linear-gradient(135deg,#e45b8d,#7a3db8)",
            "linear-gradient(135deg,#29334f,#536d9b)"
        )
    }

    Column(Modifier.fillMaxSize().padding(horizontal = 14.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("Stories / Status", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }
        Text("Share a moment with your 2Chat community.", style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = draft,
            onValueChange = { if (it.length <= 500) draft = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Write a text status") },
            minLines = 2,
            maxLines = 5
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = { selectedBackground = (selectedBackground + 1) % backgrounds.size }) {
                Text("Change background")
            }
            Text("${draft.length}/500", style = MaterialTheme.typography.labelSmall)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { onPublishText(draft.trim(), backgrounds[selectedBackground]) },
                enabled = draft.isNotBlank() && !state.publishing,
                modifier = Modifier.weight(1f)
            ) { if (state.publishing) CircularProgressIndicator() else Text("Publish text") }
            Button(onClick = onPickMedia, enabled = !state.publishing, modifier = Modifier.weight(1f)) {
                Text("Photo / Video")
            }
        }
        if (state.message.isNotBlank()) Text(state.message, color = MaterialTheme.colorScheme.primary)
        if (state.error.isNotBlank()) Text(state.error, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(12.dp))
        Text("Recent statuses", style = MaterialTheme.typography.titleMedium)
        when {
            state.loading -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            state.statuses.isEmpty() -> Text("No active statuses yet.", modifier = Modifier.padding(vertical = 18.dp))
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val grouped = state.statuses.groupBy { it.optString("username") }
                items(grouped.entries.toList(), key = { it.key }) { entry ->
                    val latest = entry.value.first()
                    val avatar = latest.optString("avatar").takeIf { it.isNotBlank() && it != "null" }
                        ?: "/images/default.png"
                    val avatarUrl = if (avatar.startsWith("https://", true) || avatar.startsWith("http://", true)) {
                        avatar
                    } else {
                        NativeApiConfig.baseUrl.trimEnd('/') + "/" + avatar.trimStart('/')
                    }
                    Card(Modifier.fillMaxWidth().clickable {
                        activeStatuses = entry.value
                        activeStatusIndex = 0
                        onOpenStatus(entry.value.first())
                    }) {
                        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            AsyncImage(
                                model = avatarUrl,
                                contentDescription = "${entry.key} profile photo",
                                modifier = Modifier.size(48.dp).background(MaterialTheme.colorScheme.surfaceVariant, CircleShape),
                                contentScale = ContentScale.Crop
                            )
                            Column(Modifier.weight(1f)) {
                                Text(if (entry.key == username) "My Status" else entry.key, style = MaterialTheme.typography.titleSmall)
                                Text("${entry.value.size} update(s) · Tap to view", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }

    val status = activeStatuses.getOrNull(activeStatusIndex)
    status?.let { currentStatus ->
        Dialog(onDismissRequest = { activeStatuses = emptyList(); activeStatusIndex = 0 }) {
            val media = currentStatus.optString("media").takeUnless { it == "null" }.orEmpty()
            val mediaType = currentStatus.optString("mediaType")
            var activeVideoView by remember(currentStatus) { mutableStateOf<VideoView?>(null) }
            DisposableEffect(currentStatus) {
                onDispose { activeVideoView?.stopPlayback() }
            }
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("@${currentStatus.optString("username")}", style = MaterialTheme.typography.titleMedium)
                        Text("${activeStatusIndex + 1}/${activeStatuses.size}", style = MaterialTheme.typography.labelMedium)
                        TextButton(onClick = { activeStatuses = emptyList(); activeStatusIndex = 0 }) { Text("Close") }
                    }
                    when {
                        mediaType == "text" -> Box(
                            Modifier.fillMaxWidth().height(280.dp).background(
                                Brush.linearGradient(listOf(MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.tertiary))
                            ).padding(18.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(currentStatus.optString("text"), color = MaterialTheme.colorScheme.onPrimary, style = MaterialTheme.typography.headlineSmall)
                        }
                        mediaType == "video" && media.isNotBlank() -> {
                            val context = LocalContext.current
                            AndroidView(
                                modifier = Modifier.fillMaxWidth().height(320.dp),
                                factory = {
                                    VideoView(context).apply {
                                        activeVideoView = this
                                        setVideoURI(Uri.parse(media))
                                        setOnPreparedListener { player -> player.isLooping = true; start() }
                                    }
                                },
                                update = { view -> if (!view.isPlaying) view.start() }
                            )
                        }
                        media.isNotBlank() -> AsyncImage(
                            model = media,
                            contentDescription = "Status photo by ${currentStatus.optString("username")}",
                            modifier = Modifier.fillMaxWidth().height(320.dp),
                            contentScale = ContentScale.Fit
                        )
                        else -> Text("This status has no media.")
                    }
                    Text(currentStatus.optString("createdAt"), style = MaterialTheme.typography.labelSmall)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(
                            enabled = activeStatusIndex > 0,
                            onClick = {
                                activeStatusIndex -= 1
                                activeStatuses.getOrNull(activeStatusIndex)?.let(onOpenStatus)
                            }
                        ) { Text("Previous") }
                        TextButton(
                            enabled = activeStatusIndex < activeStatuses.lastIndex,
                            onClick = {
                                activeStatusIndex += 1
                                activeStatuses.getOrNull(activeStatusIndex)?.let(onOpenStatus)
                            }
                        ) { Text("Next") }
                    }
                }
            }
        }
    }
}
