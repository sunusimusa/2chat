package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
internal fun NativeNotificationsScreen(
    notifications: List<JSONObject>,
    isLoading: Boolean,
    errorMessage: String,
    onRefresh: () -> Unit,
    onOpenNotification: (JSONObject) -> Unit,
    onBack: () -> Unit
) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("Notifications", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }
        if (isLoading && notifications.isEmpty()) {
            Spacer(Modifier.weight(1f))
            CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
            Spacer(Modifier.weight(1f))
        } else if (errorMessage.isNotBlank() && notifications.isEmpty()) {
            Text(errorMessage, color = MaterialTheme.colorScheme.error)
            Button(onClick = onRefresh) { Text("Try again") }
        } else if (notifications.isEmpty()) {
            Spacer(Modifier.weight(1f))
            Text("No notifications yet.", modifier = Modifier.align(Alignment.CenterHorizontally))
            Spacer(Modifier.weight(1f))
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(notifications, key = { it.optString("_id") }) { notification ->
                    val unread = !notification.optBoolean("read", false)
                    Card(
                        modifier = Modifier.fillMaxWidth().clickable { onOpenNotification(notification) },
                        colors = CardDefaults.cardColors(
                            containerColor = if (unread) MaterialTheme.colorScheme.secondaryContainer
                            else MaterialTheme.colorScheme.surfaceVariant
                        )
                    ) {
                        Column(Modifier.fillMaxWidth().padding(14.dp)) {
                            Text(
                                notification.optString("text").ifBlank { "You have a new notification." },
                                style = MaterialTheme.typography.bodyLarge
                            )
                            val createdAt = notification.optString("createdAt")
                            val dateText = runCatching {
                                val parsed = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).parse(createdAt)
                                    ?: Date()
                                SimpleDateFormat("dd MMM yyyy, HH:mm", Locale.getDefault()).format(parsed)
                            }.getOrDefault("")
                            if (dateText.isNotBlank()) {
                                Text(dateText, style = MaterialTheme.typography.labelSmall)
                            }
                            if (unread) {
                                Text("Unread", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }
        }
    }
}
