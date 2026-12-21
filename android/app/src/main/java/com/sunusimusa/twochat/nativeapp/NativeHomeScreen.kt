package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject

/**
 * Authenticated native landing screen. Only public profile fields are rendered.
 */
@Composable
internal fun NativeHomeScreen(
    username: String,
    profile: JSONObject?,
    onOpenChats: () -> Unit,
    onOpenGroups: () -> Unit,
    onOpenShorts: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenProfile: () -> Unit,
    onSignOut: () -> Unit
) {
    val firstName = profile?.optString("firstName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val lastName = profile?.optString("lastName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val displayName = listOf(firstName, lastName).filter { it.isNotBlank() }.joinToString(" ")
    val bio = profile?.optString("bio").orEmpty().takeUnless { it == "null" }.orEmpty()
    val followers = profile?.optJSONArray("followers")?.length()
    val following = profile?.optJSONArray("following")?.length()
    val isCreator = profile?.optBoolean("isCreator") == true
    val verified = profile?.optBoolean("verifiedBadgeActive") == true

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("2Chat", style = MaterialTheme.typography.headlineLarge, color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.height(20.dp))
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(20.dp)) {
                    Text(
                        displayName.ifBlank { username },
                        style = MaterialTheme.typography.headlineSmall
                    )
                    Text("@$username", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (verified || isCreator) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            listOfNotNull(
                                if (verified) "Verified" else null,
                                if (isCreator) "Creator" else null
                            ).joinToString(" • "),
                            color = MaterialTheme.colorScheme.primary,
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                    if (bio.isNotBlank()) {
                        Spacer(Modifier.height(12.dp))
                        Text(bio, style = MaterialTheme.typography.bodyMedium)
                    }
                    if (followers != null || following != null) {
                        Spacer(Modifier.height(16.dp))
                        Text(
                            "${followers ?: 0} followers  •  ${following ?: 0} following",
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }
            }
            Spacer(Modifier.height(20.dp))
            Text(
                "Your native 2Chat workspace is being built feature by feature. Chat, Shorts and the remaining account tools will be connected after their API and UI checks.",
                style = MaterialTheme.typography.bodyMedium
            )
            Spacer(Modifier.height(24.dp))
            Button(onClick = onOpenChats, modifier = Modifier.fillMaxWidth()) {
                Text("Open messages")
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onOpenGroups, modifier = Modifier.fillMaxWidth()) {
                Text("Your groups")
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onOpenShorts, modifier = Modifier.fillMaxWidth()) {
                Text("Watch Shorts")
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onOpenNotifications, modifier = Modifier.fillMaxWidth()) {
                Text("Notifications")
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onOpenProfile, modifier = Modifier.fillMaxWidth()) {
                Text("My profile")
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
                Text("Sign out")
            }
        }
    }
}
