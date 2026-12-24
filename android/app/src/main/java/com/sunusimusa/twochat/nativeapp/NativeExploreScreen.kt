package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.clickable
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
    onSelectTab: (NativeExploreTab) -> Unit, onRefresh: () -> Unit,
    onFollowPerson: (String) -> Unit, onFollowPage: (String, Boolean) -> Unit,
    onOpenProfile: (String) -> Unit, onOpenPage: (String) -> Unit, onBack: () -> Unit
) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Explore", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                TextButton(onClick = onBack) { Text("Back") }
            }
            OutlinedTextField(value = state.query, onValueChange = onQueryChange, modifier = Modifier.fillMaxWidth(), label = { Text("Search people or Pages") }, singleLine = true)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.tab == NativeExploreTab.People) Button(onClick = { onSelectTab(NativeExploreTab.People) }, modifier = Modifier.weight(1f)) { Text("People") }
                else OutlinedButton(onClick = { onSelectTab(NativeExploreTab.People) }, modifier = Modifier.weight(1f)) { Text("People") }
                if (state.tab == NativeExploreTab.Pages) Button(onClick = { onSelectTab(NativeExploreTab.Pages) }, modifier = Modifier.weight(1f)) { Text("Pages") }
                else OutlinedButton(onClick = { onSelectTab(NativeExploreTab.Pages) }, modifier = Modifier.weight(1f)) { Text("Pages") }
            }
            if (state.error.isNotBlank()) Text(state.error, color = MaterialTheme.colorScheme.error)
            if (state.message.isNotBlank()) Text(state.message, color = MaterialTheme.colorScheme.primary)
            if (state.loading) CircularProgressIndicator()
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.tab == NativeExploreTab.People) {
                    items(state.people, key = { "person-" + it.optString("_id", it.optString("username")) }) { person ->
                        val username = person.optString("username")
                        ExploreResultRow(title = if (username.isBlank()) "Unknown user" else "@$username",
                            subtitle = person.optString("bio"), action = "Follow", enabled = state.busyId.isBlank(),
                            onOpen = { if (username.isNotBlank()) onOpenProfile(username) },
                            onAction = { if (username.isNotBlank()) onFollowPerson(username) })
                    }
                } else {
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
                }
                val empty = if (state.tab == NativeExploreTab.People) state.people.isEmpty() else state.pages.isEmpty()
                if (!state.loading && empty) item { Text(if (state.query.isBlank()) "Search for people or discover active Pages." else "No results found. Try another search.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth(), enabled = !state.loading) { Text("Refresh") }
        }
    }
}

@Composable
private fun ExploreResultRow(title: String, subtitle: String, action: String, enabled: Boolean, onOpen: () -> Unit, onAction: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onOpen).padding(vertical = 10.dp, horizontal = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold)
            if (subtitle.isNotBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        TextButton(onClick = onAction, enabled = enabled) { Text(action) }
    }
}
