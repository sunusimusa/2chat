package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
internal fun NativeFeedScreen(
    posts: List<JSONObject>,
    username: String,
    isLoading: Boolean,
    errorMessage: String,
    actionMessage: String,
    busyPostIds: Set<String>,
    isPublishing: Boolean,
    onPublishTextPost: (String) -> Unit,
    onPickPhotos: () -> Unit,
    onPickVideo: () -> Unit,
    selectedMediaCount: Int,
    onClearSelectedMedia: () -> Unit,
    onRefresh: () -> Unit,
    onLike: (String) -> Unit,
    onComment: (String, String) -> Unit,
    onBack: () -> Unit
) {
    var postDraft by remember { mutableStateOf("") }
    LaunchedEffect(actionMessage) {
        if (actionMessage == "Post published.") postDraft = ""
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 14.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("Feed", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }
        if (actionMessage.isNotBlank()) {
            Text(actionMessage, color = if (actionMessage == "Post published.") MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error)
        }
        OutlinedTextField(
            value = postDraft,
            onValueChange = { postDraft = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("What is happening?") },
            minLines = 2,
            maxLines = 5
        )
        Button(
            onClick = { onPublishTextPost(postDraft) },
            enabled = (postDraft.isNotBlank() || selectedMediaCount > 0) && !isPublishing,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (isPublishing) CircularProgressIndicator() else Text("Publish post")
        }
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            TextButton(onClick = onPickPhotos, enabled = !isPublishing) { Text("Add photos") }
            TextButton(onClick = onPickVideo, enabled = !isPublishing) { Text("Add video") }
            if (selectedMediaCount > 0) {
                TextButton(onClick = onClearSelectedMedia, enabled = !isPublishing) {
                    Text("Clear media ($selectedMediaCount)")
                }
            }
        }
        if (isLoading && posts.isEmpty()) {
            Spacer(Modifier.weight(1f))
            CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
            Spacer(Modifier.weight(1f))
        } else if (errorMessage.isNotBlank() && posts.isEmpty()) {
            Text(errorMessage, color = MaterialTheme.colorScheme.error)
            Button(onClick = onRefresh) { Text("Try again") }
        } else if (posts.isEmpty()) {
            Spacer(Modifier.weight(1f))
            Text("No posts to show yet.", modifier = Modifier.align(Alignment.CenterHorizontally))
            Spacer(Modifier.weight(1f))
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(posts, key = { it.optString("_id") }) { post ->
                    val postId = post.optString("_id")
                    val liked = (0 until (post.optJSONArray("likes")?.length() ?: 0))
                        .any { post.optJSONArray("likes")?.optString(it) == username }
                    val imageUrls = post.optJSONArray("images")
                    val media = buildList {
                        if (imageUrls != null) {
                            for (i in 0 until imageUrls.length()) {
                                imageUrls.optString(i).takeIf { it.startsWith("https://") }?.let(::add)
                            }
                        }
                        if (isEmpty()) post.optString("image").takeIf { it.startsWith("https://") }?.let(::add)
                    }
                    var commentText by remember(postId) { mutableStateOf("") }
                    Card(Modifier.fillMaxWidth()) {
                        Column(
                            Modifier.fillMaxWidth().padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            Text("@${post.optString("username")}", style = MaterialTheme.typography.titleMedium)
                            val text = post.optString("text").takeUnless { it == "null" }.orEmpty()
                            if (text.isNotBlank()) Text(text, style = MaterialTheme.typography.bodyLarge)
                            media.forEach { url ->
                                AsyncImage(
                                    model = url,
                                    contentDescription = "Post image",
                                    modifier = Modifier.fillMaxWidth().height(240.dp),
                                    contentScale = ContentScale.Crop
                                )
                            }
                            if (post.optString("video").startsWith("https://")) {
                                Text("This post contains a video. Video playback is not yet implemented in the native feed.",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall)
                            }
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                TextButton(
                                    onClick = { onLike(postId) },
                                    enabled = postId !in busyPostIds
                                ) { Text(if (liked) "♥ Liked" else "♡ Like") }
                                Text("${post.optJSONArray("likes")?.length() ?: 0} likes")
                                Text("${post.optJSONArray("comments")?.length() ?: 0} comments")
                            }
                            val comments = post.optJSONArray("comments")
                            if (comments != null) {
                                val firstVisibleComment = maxOf(0, comments.length() - 3)
                                for (i in firstVisibleComment until comments.length()) {
                                    val comment = comments.optJSONObject(i) ?: continue
                                    Text("@${comment.optString("username")}: ${comment.optString("text")}",
                                        style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            OutlinedTextField(
                                value = commentText,
                                onValueChange = { commentText = it },
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("Write a comment") },
                                singleLine = true
                            )
                            Button(
                                onClick = {
                                    onComment(postId, commentText)
                                    commentText = ""
                                },
                                enabled = commentText.isNotBlank() && postId !in busyPostIds
                            ) { Text("Comment") }
                        }
                    }
                }
            }
        }
    }
}
