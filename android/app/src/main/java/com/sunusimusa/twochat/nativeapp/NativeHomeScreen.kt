package com.sunusimusa.twochat.nativeapp

import android.content.Intent
import com.sunusimusa.twochat.MainActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONObject

/**
 * Native 2Chat dashboard. Renders only profile fields already approved for the
 * authenticated owner response; all actions remain connected to existing callbacks.
 */
@Composable
internal fun NativeHomeScreen(
    username: String,
    profile: JSONObject?,
    onOpenFeed: () -> Unit,
    onOpenExplore: () -> Unit,
    onOpenStories: () -> Unit,
    onOpenFriends: () -> Unit,
    onOpenPages: () -> Unit,
    onOpenChats: () -> Unit,
    onOpenGroups: () -> Unit,
    onOpenShorts: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenProfile: () -> Unit,
    onSignOut: () -> Unit
) {
    fun safeString(key: String): String =
        profile?.optString(key).orEmpty().takeUnless { it == "null" }.orEmpty()

    val context = LocalContext.current
    val firstName = safeString("firstName")
    val lastName = safeString("lastName")
    val displayName = listOf(firstName, lastName)
        .filter { it.isNotBlank() }
        .joinToString(" ")
        .ifBlank { username }
    val bio = safeString("bio")
    val followers = profile?.optJSONArray("followers")?.length() ?: 0
    val following = profile?.optJSONArray("following")?.length() ?: 0
    val isCreator = profile?.optBoolean("isCreator") == true
    val verified = profile?.optBoolean("verifiedBadgeActive") == true

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    "2Chat",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    "Your world, connected.",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    "Good to see you, $displayName",
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(26.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.primaryContainer
                )
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            "YOUR PROFILE",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            fontWeight = FontWeight.Bold
                        )
                        if (verified || isCreator) {
                            Text(
                                listOfNotNull(
                                    if (verified) "✓ Verified" else null,
                                    if (isCreator) "Creator" else null
                                ).joinToString("  •  "),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                    Text(
                        displayName,
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        "@$username",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                    if (bio.isNotBlank()) {
                        Text(
                            bio,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        ProfileStat(
                            modifier = Modifier.weight(1f),
                            value = followers.toString(),
                            label = "Followers"
                        )
                        ProfileStat(
                            modifier = Modifier.weight(1f),
                            value = following.toString(),
                            label = "Following"
                        )
                    }
                    OutlinedButton(
                        onClick = onOpenProfile,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("View and edit profile")
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    "Explore 2Chat",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    "Pick up where your community is active.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            DashboardAction(
                title = "Explore",
                subtitle = "Discover people and Pages across 2Chat",
                symbol = "⌕",
                onClick = onOpenExplore,
                primary = true
            )
            DashboardAction(
                title = "Feed",
                subtitle = "See posts from the 2Chat community",
                symbol = "▤",
                onClick = onOpenFeed,
                primary = true
            )
            DashboardAction(
                title = "Friends & Follow",
                subtitle = "Manage friends and friend requests",
                symbol = "◎",
                onClick = onOpenFriends,
                primary = true
            )
            DashboardAction(
                title = "My Pages",
                subtitle = "Create and manage your 2Chat Pages",
                symbol = "▣",
                onClick = onOpenPages,
                primary = true
            )
            DashboardAction(
                title = "Stories / Status",
                subtitle = "Share photos, videos and text for 24 hours",
                symbol = "◉",
                onClick = onOpenStories,
                primary = true
            )
            DashboardAction(
                title = "Messages",
                subtitle = "Continue private conversations",
                symbol = "✉",
                onClick = onOpenChats,
                primary = true
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                DashboardAction(
                    modifier = Modifier.weight(1f),
                    title = "Groups",
                    subtitle = "Talk together",
                    symbol = "◎",
                    onClick = onOpenGroups
                )
                DashboardAction(
                    modifier = Modifier.weight(1f),
                    title = "Shorts",
                    subtitle = "Watch and share",
                    symbol = "▶",
                    onClick = onOpenShorts
                )
            }
            DashboardAction(
                title = "Notifications",
                subtitle = "See your latest activity",
                symbol = "●",
                onClick = onOpenNotifications
            )

            DashboardAction(
                title = "Open full 2Chat",
                subtitle = "Use the legacy web experience for features not yet available natively",
                symbol = "↗",
                onClick = {
                    context.startActivity(Intent(context, MainActivity::class.java))
                }
            )

            OutlinedButton(
                onClick = onSignOut,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Sign out")
            }
            Text(
                "2Chat • Stay connected",
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun ProfileStat(
    modifier: Modifier = Modifier,
    value: String,
    label: String
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            value,
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
            fontWeight = FontWeight.Bold
        )
        Text(
            label,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onPrimaryContainer
        )
    }
}

@Composable
private fun DashboardAction(
    title: String,
    subtitle: String,
    symbol: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = false
) {
    val colors = if (primary) {
        CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
    } else {
        CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    }
    Card(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = colors
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                symbol,
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.Bold
            )
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
