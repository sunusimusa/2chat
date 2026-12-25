package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun NativeFriendsScreen(
    friends: List<JSONObject>, requests: List<JSONObject>, searchResults: List<JSONObject>, blocked: List<JSONObject>, followers: List<String>, following: List<String>, loading: Boolean, busy: Boolean,
    message: String, error: String, onRefresh: () -> Unit, onSendRequest: (String) -> Unit,
    onAccept: (String) -> Unit, onReject: (String) -> Unit, onToggleFollow: (String) -> Unit,
    onSearch: (String) -> Unit, onLoadBlocked: () -> Unit, onUnblock: (String) -> Unit, onBack: () -> Unit
) {
    var target by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("Friends & Follow", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }
        OutlinedTextField(value = target, onValueChange = { target = it.take(50) },
            modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Username to add") }, enabled = !busy)
        Button(onClick = { onSendRequest(target.trim()) }, enabled = target.isNotBlank() && !busy,
            modifier = Modifier.fillMaxWidth()) { Text("Send friend request") }
        OutlinedButton(onClick = { onToggleFollow(target.trim()) }, enabled = target.isNotBlank() && !busy,
            modifier = Modifier.fillMaxWidth()) { Text(if (following.any { it.equals(target.trim(), ignoreCase = true) }) "Unfollow" else "Follow") }
        if (message.isNotBlank()) Text(message, color = MaterialTheme.colorScheme.primary)
        if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        Text("People search", style = MaterialTheme.typography.titleMedium)
        OutlinedButton(onClick = { onSearch(target.trim()) }, enabled = target.trim().length >= 2 && !busy, modifier = Modifier.fillMaxWidth()) { Text("Search people") }
        Text("Pending requests (" + requests.size + ")", style = MaterialTheme.typography.titleMedium)
        if (requests.isEmpty() && !loading) Text("No pending requests.")
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (searchResults.isNotEmpty()) {
                item { Text("Search results", style = MaterialTheme.typography.titleMedium) }
                items(searchResults.take(10), key = { "search-" + it.optString("_id", it.optString("username")) }) { person ->
                    val username = person.optString("username")
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("@" + username, modifier = Modifier.weight(1f))
                        TextButton(enabled = !busy, onClick = { onToggleFollow(username) }) { Text(if (following.any { it.equals(username, ignoreCase = true) }) "Unfollow" else "Follow") }
                    }
                }
            }
            items(requests, key = { it.optString("_id") }) { request ->
                Card(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("@" + request.optString("sender"), modifier = Modifier.weight(1f))
                        TextButton(enabled = !busy, onClick = { onAccept(request.optString("_id")) }) { Text("Accept") }
                        TextButton(enabled = !busy, onClick = { onReject(request.optString("_id")) }) { Text("Reject") }
                    }
                }
            }
            item { Text("Followers (" + followers.size + ")", style = MaterialTheme.typography.titleMedium) }
            items(followers) { username -> Text("@" + username, Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) }
            item { Text("Following (" + following.size + ")", style = MaterialTheme.typography.titleMedium) }
            items(following) { username -> Text("@" + username, Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) }
            item { Text("Your friends (" + friends.size + ")", style = MaterialTheme.typography.titleMedium) }
            if (friends.isEmpty()) item { Text("Your friends list is empty.") }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Blocked users (" + blocked.size + ")", style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = onLoadBlocked) { Text("Refresh") }
                }
            }
            items(blocked, key = { it.optString("_id") }) { person ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("@" + person.optString("username"), modifier = Modifier.weight(1f))
                    TextButton(enabled = !busy, onClick = { onUnblock(person.optString("_id")) }) { Text("Unblock") }
                }
            }
            items(friends) { friend ->
                val name = friend.optString("username").ifBlank { friend.optString("name") }
                Card(Modifier.fillMaxWidth()) { Text("@" + name, Modifier.padding(14.dp)) }
            }
        }
    }
}
