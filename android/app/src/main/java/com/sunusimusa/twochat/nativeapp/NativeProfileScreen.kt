package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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

@Composable
internal fun NativeProfileScreen(
    username: String,
    profile: JSONObject?,
    isRefreshing: Boolean,
    errorMessage: String,
    onRefresh: () -> Unit,
    onBack: () -> Unit
) {
    val firstName = profile?.optString("firstName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val lastName = profile?.optString("lastName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val fullName = listOf(firstName, lastName).filter { it.isNotBlank() }.joinToString(" ")
    val bio = profile?.optString("bio").orEmpty().takeUnless { it == "null" }.orEmpty()
    val followers = profile?.optJSONArray("followers")?.length() ?: 0
    val following = profile?.optJSONArray("following")?.length() ?: 0
    val verified = profile?.optBoolean("verifiedBadgeActive") == true
    val creator = profile?.optBoolean("isCreator") == true
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("My profile", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh, enabled = !isRefreshing) { Text("Refresh") }
        }
        if (isRefreshing) CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
        if (errorMessage.isNotBlank()) Text(errorMessage, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(16.dp))
        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
            Column(Modifier.padding(20.dp)) {
                Text(fullName.ifBlank { username }, style = MaterialTheme.typography.headlineMedium)
                Text("@$username", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (verified || creator) {
                    Spacer(Modifier.height(8.dp))
                    Text(listOfNotNull(if (verified) "Verified" else null, if (creator) "Creator" else null).joinToString(" • "),
                        color = MaterialTheme.colorScheme.primary)
                }
                if (bio.isNotBlank()) {
                    Spacer(Modifier.height(12.dp))
                    Text(bio, style = MaterialTheme.typography.bodyLarge)
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(followers.toString(), style = MaterialTheme.typography.titleLarge)
                Text("Followers")
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(following.toString(), style = MaterialTheme.typography.titleLarge)
                Text("Following")
            }
        }
        Spacer(Modifier.height(16.dp))
        Text("Account information", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        ProfileValue("Email", profile?.optString("email").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
        ProfileValue("Phone", profile?.optString("phoneNumber").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
        ProfileValue("Phone verified", if (profile?.optBoolean("phoneNumberVerified") == true) "Yes" else "No")
        ProfileValue("Account type", profile?.optString("accountType").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Standard" })
        ProfileValue("Date of birth", profile?.optString("dateOfBirth").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
        Spacer(Modifier.height(12.dp))
        Text("This native profile currently displays the account data returned by the secure profile API. Profile editing and photo uploads will be migrated after their exact server upload contracts are verified.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (profile == null && !isRefreshing) Button(onClick = onRefresh) { Text("Load profile") }
    }
}

@Composable
private fun ProfileValue(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
