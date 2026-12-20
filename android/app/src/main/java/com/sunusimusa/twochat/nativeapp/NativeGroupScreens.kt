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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Divider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun NativeGroupListScreen(
    groups: List<JSONObject>,
    isLoading: Boolean,
    errorMessage: String,
    onRefresh: () -> Unit,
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
                    Column(Modifier.fillMaxWidth().padding(vertical = 14.dp)) {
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
                        val lastMessage = group.optString("lastMessage")
                        if (lastMessage.isNotBlank() && lastMessage != "null") {
                            Text("Latest: $lastMessage", style = MaterialTheme.typography.bodySmall)
                        }
                        Divider(Modifier.padding(top = 12.dp))
                    }
                }
            }
        }
    }
}
