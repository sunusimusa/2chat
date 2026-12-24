package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun NativeExploreScreen(
    state: NativeExploreUiState, onQueryChange: (String) -> Unit,
    onSelectTab: (NativeExploreTab) -> Unit, onRefresh: () -> Unit, onLoadMore: () -> Unit,
    followingUsernames: Set<String>, onFollowPerson: (String) -> Unit, onFollowPage: (String, Boolean) -> Unit,
    onOpenPage: (String) -> Unit, onClosePage: () -> Unit, onOpenShort: (JSONObject) -> Unit, onBack: () -> Unit
) {
    state.selectedPage?.let { page ->
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            TextButton(onClick = onClosePage) { Text("Back to Explore") }
            Text(page.optString("name"), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text("@" + page.optString("username") + " • " + page.optString("category"))
            if (page.optBoolean("verifiedBadgeActive")) Text("Verified Page", color = MaterialTheme.colorScheme.primary)
            Text(page.optString("description"))
            Text(page.optInt("followersCount").toString() + " followers")
            listOf("city", "country", "website", "contactEmail", "phone").forEach { key ->
                val value = page.optString(key)
                if (value.isNotBlank() && value != "null") Text(key + ": " + value)
            }
        }
        return
    }
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Explore", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                TextButton(onClick = onBack) { Text("Back") }
            }
            OutlinedTextField(value = state.query, onValueChange = onQueryChange, modifier = Modifier.fillMaxWidth(), label = { Text("Search people, Pages or Shorts") }, singleLine = true)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.tab == NativeExploreTab.People) Button(onClick = { onSelectTab(NativeExploreTab.People) }, modifier = Modifier.weight(1f)) { Text("People") }
                else OutlinedButton(onClick = { onSelectTab(NativeExploreTab.People) }, modifier = Modifier.weight(1f)) { Text("People") }
                if (state.tab == NativeExploreTab.Pages) Button(onClick = { onSelectTab(NativeExploreTab.Pages) }, modifier = Modifier.weight(1f)) { Text("Pages") }
                else OutlinedButton(onClick = { onSelectTab(NativeExploreTab.Pages) }, modifier = Modifier.weight(1f)) { Text("Pages") }
                if (state.tab == NativeExploreTab.Shorts) Button(onClick = { onSelectTab(NativeExploreTab.Shorts) }, modifier = Modifier.weight(1f)) { Text("Shorts") }
                else OutlinedButton(onClick = { onSelectTab(NativeExploreTab.Shorts) }, modifier = Modifier.weight(1f)) { Text("Shorts") }
            }
            if (state.error.isNotBlank()) Text(state.error, color = MaterialTheme.colorScheme.error)
            if (state.message.isNotBlank()) Text(state.message, color = MaterialTheme.colorScheme.primary)
            if (state.loading) CircularProgressIndicator()
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.tab == NativeExploreTab.People) {
                    items(state.people, key = { "person-" + it.optString("_id", it.optString("username")) }) { person ->
                        val username = person.optString("username")
                        val following = person.optBoolean("isFollowing") || followingUsernames.any { it.equals(username, ignoreCase = true) }
                        ExploreResultRow(title = if (username.isBlank()) "Unknown user" else "@$username",
                            subtitle = person.optString("bio"), action = if (following) "Following" else "Follow", enabled = state.busyId.isBlank(),
                            onAction = { if (username.isNotBlank()) onFollowPerson(username) })
                    }
                } else if (state.tab == NativeExploreTab.Pages) {
                    items(state.pages, key = { "page-" + it.optString("id", it.optString("username")) }) { page ->
                        val id = page.optString("id")
                        val username = page.optString("username")
                        val following = page.optBoolean("isFollowing")
                        val subtitle = listOf(page.optString("category"), page.optString("description"), page.optInt("followersCount").toString() + " followers").filter { it.isNotBlank() }.joinToString(" • ")
                        ExploreResultRow(title = page.optString("name").ifBlank { "@$username" },
                            subtitle = subtitle, action = if (following) "Following" else "Follow",
                            enabled = state.busyId.isBlank(), onOpen = { if (username.isNotBlank()) onOpenPage(username) },
                            onAction = { if (id.isNotBlank()) onFollowPage(id, following) })
                    }
                } else {
                    items(state.shorts, key = { "short-" + it.optString("_id") }) { video ->
                        val username = video.optString("username")
                        val caption = video.optString("caption")
                        val tags = video.optJSONArray("hashtags")?.let { array -> (0 until array.length()).mapNotNull { array.optString(it).takeIf(String::isNotBlank) }.joinToString(" ") { tag -> "#" + tag } }.orEmpty()
                        ExploreResultRow(title = if (username.isBlank()) "2Chat Short" else "@" + username,
                            subtitle = listOf(caption, tags).filter(String::isNotBlank).joinToString(" • "), action = "Watch", enabled = true, onOpen = { onOpenShort(video) }, onAction = { onOpenShort(video) })
                    }
                }
                val empty = when (state.tab) {
                    NativeExploreTab.People -> state.people.isEmpty()
                    NativeExploreTab.Pages -> state.pages.isEmpty()
                    NativeExploreTab.Shorts -> state.shorts.isEmpty()
                }
                if (!state.loading && empty) item { Text(if (state.query.isBlank()) "Search for people, discover active Pages or find Shorts by caption and hashtag." else "No results found. Try another search.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            if (state.hasMore) {
                OutlinedButton(onClick = onLoadMore, modifier = Modifier.fillMaxWidth(), enabled = !state.loading && !state.loadingMore) {
                    if (state.loadingMore) CircularProgressIndicator() else Text("Load more")
                }
            }
            OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth(), enabled = !state.loading) { Text("Refresh") }
        }
    }
}

@Composable
private fun ExploreResultRow(title: String, subtitle: String, action: String, enabled: Boolean, onOpen: () -> Unit = {}, onAction: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(vertical = 10.dp, horizontal = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold)
            if (subtitle.isNotBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        TextButton(onClick = onAction, enabled = enabled) { Text(action) }
    }
}
