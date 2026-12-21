package com.sunusimusa.twochat.nativeapp

import android.net.Uri
import android.widget.VideoView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject

private fun isTrustedShortVideoUrl(value: String): Boolean = runCatching {
    val uri = java.net.URI(value)
    val host = uri.host?.lowercase().orEmpty()
    uri.scheme.equals("https", true) && uri.userInfo == null &&
        (uri.port == -1 || uri.port == 443) &&
        (host == "res.cloudinary.com" || host.endsWith(".backblazeb2.com"))
}.getOrDefault(false)

@Composable
internal fun NativeShortsScreen(
    videos: List<JSONObject>,
    username: String,
    isLoading: Boolean,
    errorMessage: String,
    savedVideoIds: Set<String>,
    followedCreators: Set<String>,
    pendingVideoUri: Uri?,
    isUploading: Boolean,
    onPickVideo: () -> Unit,
    onCancelUpload: () -> Unit,
    onUploadVideo: (Uri, String, String, (Boolean, String) -> Unit) -> Unit,
    onRefresh: () -> Unit,
    onView: (String) -> Unit,
    onLike: (String, (Boolean, String) -> Unit) -> Unit,
    onComment: (String, String, (Boolean, String) -> Unit) -> Unit,
    onSave: (String, (Boolean, String) -> Unit) -> Unit,
    onShare: (JSONObject) -> Unit,
    onFollow: (String, (Boolean, String) -> Unit) -> Unit,
    onBack: () -> Unit
) {
    val pagerState = rememberPagerState(pageCount = { videos.size.coerceAtLeast(1) })
    var commentVideoId by remember { mutableStateOf<String?>(null) }
    var commentDraft by remember { mutableStateOf("") }
    var commentSending by remember { mutableStateOf(false) }
    var uploadCaption by remember { mutableStateOf("") }
    var uploadHashtags by remember { mutableStateOf("") }
    var actionError by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf<Set<String>>(emptySet()) }
    var likedState by remember { mutableStateOf<Map<String, Boolean>>(emptyMap()) }
    var likeCounts by remember { mutableStateOf<Map<String, Int>>(emptyMap()) }
    var savedState by remember { mutableStateOf(savedVideoIds) }
    var followingState by remember { mutableStateOf(followedCreators) }
    var localComments by remember { mutableStateOf<Map<String, List<String>>>(emptyMap()) }

    LaunchedEffect(pagerState.currentPage, videos.size) {
        videos.getOrNull(pagerState.currentPage)?.optString("_id")?.takeIf { it.isNotBlank() }?.let(onView)
    }
    LaunchedEffect(savedVideoIds) { savedState = savedVideoIds }

    Surface(Modifier.fillMaxSize(), color = Color.Black) {
        Box(Modifier.fillMaxSize()) {
            when {
                isLoading && videos.isEmpty() -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                videos.isEmpty() -> Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("No Shorts available yet.", color = Color.White)
                    if (errorMessage.isNotBlank()) Text(errorMessage, color = Color.LightGray)
                    Button(onClick = onRefresh) { Text("Try again") }
                    Spacer(Modifier.height(8.dp))
                    TextButton(onClick = onPickVideo) { Text("Upload your first Short", color = Color.White) }
                }
                else -> VerticalPager(
                    state = pagerState,
                    modifier = Modifier.fillMaxSize(),
                    key = { page -> videos.getOrNull(page)?.optString("_id") ?: page }
                ) { page ->
                    val video = videos[page]
                    val id = video.optString("_id")
                    val creator = video.optString("username")
                    val likesArray = video.optJSONArray("likes")
                    val initiallyLiked = (0 until (likesArray?.length() ?: 0)).any { likesArray?.optString(it) == username }
                    val liked = likedState[id] ?: initiallyLiked
                    val likes = likeCounts[id] ?: (likesArray?.length() ?: 0)
                    val saved = id in savedState
                    val following = creator in followingState
                    val url = video.optString("video")

                    Box(Modifier.fillMaxSize().background(Color.Black)) {
                        if (isTrustedShortVideoUrl(url)) {
                            AndroidView(
                                factory = { context ->
                                    VideoView(context).apply {
                                        tag = false
                                        setVideoURI(Uri.parse(url))
                                        setOnPreparedListener { player ->
                                            player.isLooping = true
                                            tag = true
                                            if (page == pagerState.currentPage) start()
                                        }
                                    }
                                },
                                modifier = Modifier.fillMaxSize(),
                                update = { view ->
                                    if (view.tag == true) {
                                        if (page == pagerState.currentPage && !view.isPlaying) view.start()
                                        else if (page != pagerState.currentPage && view.isPlaying) view.pause()
                                    }
                                },
                                onRelease = { view -> runCatching { view.stopPlayback() } }
                            )
                        } else {
                            Text("This video link is unavailable or not trusted.", color = Color.White, modifier = Modifier.align(Alignment.Center))
                        }

                        Column(Modifier.align(Alignment.TopStart).padding(12.dp)) {
                            TextButton(onClick = onBack) { Text("‹ Back", color = Color.White) }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("2Chat Shorts", color = Color.White, style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.width(12.dp))
                                TextButton(onClick = onPickVideo) { Text("+ Upload", color = Color.White) }
                            }
                        }

                        Column(
                            Modifier.align(Alignment.BottomStart).fillMaxWidth(0.78f).padding(start = 16.dp, bottom = 28.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("@$creator", color = Color.White, style = MaterialTheme.typography.titleMedium)
                                if (creator.isNotBlank() && creator != username) {
                                    TextButton(
                                        enabled = "follow:$creator" !in busy,
                                        onClick = {
                                            busy = busy + "follow:$creator"
                                            onFollow(creator) { ok, message ->
                                                busy = busy - "follow:$creator"
                                                if (ok) followingState = if (following) followingState - creator else followingState + creator
                                                else actionError = message
                                            }
                                        }
                                    ) { Text(if (following) "Following" else "Follow", color = Color.White) }
                                }
                            }
                            val caption = video.optString("caption")
                            if (caption.isNotBlank() && caption != "null") Text(caption, color = Color.White)
                            val tags = video.optJSONArray("hashtags")
                            if (tags != null && tags.length() > 0) {
                                Text((0 until tags.length()).joinToString(" ") { "#${tags.optString(it)}" }, color = Color.White)
                            }
                            Text("${video.optInt("views")} views", color = Color.LightGray, style = MaterialTheme.typography.labelSmall)
                        }

                        Column(
                            Modifier.align(Alignment.CenterEnd).padding(end = 10.dp, bottom = 30.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            TextButton(enabled = "like:$id" !in busy, onClick = {
                                busy = busy + "like:$id"
                                onLike(id) { ok, message ->
                                    busy = busy - "like:$id"
                                    if (ok) {
                                        likedState = likedState + (id to !liked)
                                        likeCounts = likeCounts + (id to (likes + if (liked) -1 else 1).coerceAtLeast(0))
                                    } else actionError = message
                                }
                            }) { Text(if (liked) "♥" else "♡", color = if (liked) Color(0xFF168BFF) else Color.White, style = MaterialTheme.typography.headlineMedium) }
                            Text(likes.toString(), color = Color.White)
                            TextButton(onClick = { commentVideoId = id; commentDraft = "" }) { Text("Comments", color = Color.White) }
                            Text("${video.optJSONArray("comments")?.length() ?: 0}", color = Color.White)
                            TextButton(enabled = "save:$id" !in busy, onClick = {
                                busy = busy + "save:$id"
                                onSave(id) { ok, message ->
                                    busy = busy - "save:$id"
                                    if (ok) savedState = if (saved) savedState - id else savedState + id
                                    else actionError = message
                                }
                            }) { Text(if (saved) "★ Saved" else "☆ Save", color = Color.White) }
                            TextButton(onClick = { onShare(video) }) { Text("↗ Share", color = Color.White) }
                        }
                    }
                }
            }

            if (actionError.isNotBlank()) {
                Text(actionError, color = Color.White, modifier = Modifier.align(Alignment.TopCenter)
                    .padding(top = 72.dp).background(Color(0xAA202020)).padding(8.dp))
            }

            val selected = videos.firstOrNull { it.optString("_id") == commentVideoId }
            if (pendingVideoUri != null) {
                AlertDialog(
                    onDismissRequest = { if (!isUploading) onCancelUpload() },
                    title = { Text("Upload a Short") },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Video selected. Maximum file size: 100 MB.")
                            OutlinedTextField(
                                value = uploadCaption,
                                onValueChange = { uploadCaption = it.take(500) },
                                label = { Text("Caption") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = uploadHashtags,
                                onValueChange = { uploadHashtags = it.take(600) },
                                label = { Text("Hashtags (optional)") },
                                placeholder = { Text("#2Chat #Shorts") },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    },
                    confirmButton = {
                        TextButton(
                            enabled = !isUploading,
                            onClick = {
                                val uri = pendingVideoUri ?: return@TextButton
                                onUploadVideo(uri, uploadCaption.trim(), uploadHashtags.trim()) { success, message ->
                                    if (success) {
                                        uploadCaption = ""
                                        uploadHashtags = ""
                                        actionError = ""
                                        onCancelUpload()
                                    } else actionError = message
                                }
                            }
                        ) {
                            if (isUploading) CircularProgressIndicator() else Text("Upload")
                        }
                    },
                    dismissButton = {
                        TextButton(enabled = !isUploading, onClick = onCancelUpload) { Text("Cancel") }
                    }
                )
            }

            if (commentVideoId != null) {
                val array = selected?.optJSONArray("comments")
                val rows = buildList {
                    if (array != null) for (index in 0 until array.length()) {
                        val item = array.optJSONObject(index) ?: continue
                        add("@${item.optString("username")}: ${item.optString("text")}")
                    }
                    addAll(localComments[commentVideoId].orEmpty())
                }
                AlertDialog(
                    onDismissRequest = { if (!commentSending) commentVideoId = null },
                    title = { Text("Comments") },
                    text = {
                        Column {
                            LazyColumn(Modifier.fillMaxWidth().height(210.dp)) {
                                items(rows) { Text(it, Modifier.padding(vertical = 5.dp)) }
                            }
                            OutlinedTextField(
                                value = commentDraft,
                                onValueChange = { commentDraft = it.take(1000) },
                                label = { Text("Write a comment") },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    },
                    confirmButton = {
                        TextButton(enabled = commentDraft.isNotBlank() && !commentSending, onClick = {
                            val id = commentVideoId ?: return@TextButton
                            val value = commentDraft.trim()
                            commentSending = true
                            onComment(id, value) { ok, message ->
                                commentSending = false
                                if (ok) {
                                    localComments = localComments + (id to (localComments[id].orEmpty() + "@$username: $value"))
                                    commentDraft = ""
                                } else actionError = message
                            }
                        }) { Text(if (commentSending) "Sending…" else "Send") }
                    },
                    dismissButton = { TextButton(enabled = !commentSending, onClick = { commentVideoId = null }) { Text("Close") } }
                )
            }
        }
    }
}
