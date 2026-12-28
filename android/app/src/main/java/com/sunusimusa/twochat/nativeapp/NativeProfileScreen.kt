package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun NativeProfileScreen(
    username: String,
    profile: JSONObject?,
    isRefreshing: Boolean,
    isSaving: Boolean,
    errorMessage: String,
    saveMessage: String,
    isUploadingImage: Boolean,
    imageMessage: String,
    onRefresh: () -> Unit,
    onSave: (String, String) -> Unit,
    onPickAvatar: () -> Unit,
    onPickCover: () -> Unit,
    onBack: () -> Unit
) {
    val firstName = profile?.optString("firstName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val lastName = profile?.optString("lastName").orEmpty().takeUnless { it == "null" }.orEmpty()
    val fullName = listOf(firstName, lastName).filter { it.isNotBlank() }.joinToString(" ")
    val bio = profile?.optString("bio").orEmpty().takeUnless { it == "null" }.orEmpty()
    val followers = profile?.optJSONArray("followers")?.length() ?: 0
    val following = profile?.optJSONArray("following")?.length() ?: 0
    val verified = profile?.optBoolean("verifiedBadgeActive") == true
    val avatarUrl = safeProfileImageUrl(profile?.optString("avatar").orEmpty())
    val coverUrl = safeProfileImageUrl(profile?.optString("cover").orEmpty())
    val creator = profile?.optBoolean("isCreator") == true
    var editedUsername by rememberSaveable(username) { mutableStateOf(username) }
    var editedBio by rememberSaveable(username) { mutableStateOf(bio) }
    val cleanEditedUsername = editedUsername.trim()
    val usernameValid = NativeProfileValidation.isValidUsername(cleanEditedUsername)

    LaunchedEffect(profile, username) {
        editedUsername = username
        editedBio = bio
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("My profile", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onRefresh, enabled = !isRefreshing && !isSaving) { Text("Refresh") }
        }
        if (isRefreshing) CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
        if (errorMessage.isNotBlank()) Text(errorMessage, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(16.dp))
        Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
            Column {
                if (coverUrl != null) {
                    AsyncImage(
                        model = coverUrl,
                        contentDescription = "Profile cover photo",
                        modifier = Modifier.fillMaxWidth().height(132.dp),
                        contentScale = ContentScale.Crop
                    )
                } else {
                    Spacer(Modifier.fillMaxWidth().height(18.dp))
                }
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 20.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    if (avatarUrl != null) {
                        AsyncImage(
                            model = avatarUrl,
                            contentDescription = "Profile avatar",
                            modifier = Modifier.size(76.dp).clip(CircleShape),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Surface(
                            modifier = Modifier.size(76.dp).clip(CircleShape),
                            color = MaterialTheme.colorScheme.primaryContainer
                        ) {
                            androidx.compose.foundation.layout.Box(
                                modifier = Modifier.padding(18.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(username.take(1).uppercase(), style = MaterialTheme.typography.headlineMedium)
                            }
                        }
                    }
                    Column(Modifier.weight(1f)) {
                        Text(fullName.ifBlank { username }, style = MaterialTheme.typography.headlineMedium)
                        Text("@$username", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) {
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
        }
        Spacer(Modifier.height(12.dp))
        Text("Profile photos", style = MaterialTheme.typography.titleMedium)
        Text("JPEG, PNG or WebP • Maximum 5 MB", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onClick = onPickAvatar, enabled = !isUploadingImage && !isSaving) { Text("Change avatar") }
            TextButton(onClick = onPickCover, enabled = !isUploadingImage && !isSaving) { Text("Change cover") }
        }
        if (isUploadingImage) CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
        if (imageMessage.isNotBlank()) {
            Text(imageMessage, color = if (imageMessage.startsWith("Profile image updated")) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error)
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
        Spacer(Modifier.height(20.dp))
        Text("Edit profile", style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = editedUsername,
            onValueChange = { editedUsername = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Username") },
            supportingText = {
                Text(
                    if (usernameValid || cleanEditedUsername.isBlank()) {
                        "3–30 characters. Letters, numbers, dots, underscores and hyphens."
                    } else {
                        "Use 3–30 characters; start and end with a letter or number."
                    }
                )
            },
            isError = cleanEditedUsername.isNotBlank() && !usernameValid,
            singleLine = true,
            enabled = !isSaving
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = editedBio,
            onValueChange = { if (it.length <= 500) editedBio = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Bio") },
            supportingText = { Text("${editedBio.length}/500") },
            minLines = 3,
            maxLines = 5,
            enabled = !isSaving
        )
        if (saveMessage.isNotBlank()) {
            Text(
                saveMessage,
                color = if (saveMessage.startsWith("Profile updated")) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall
            )
        }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = { onSave(editedUsername.trim(), editedBio) },
            modifier = Modifier.fillMaxWidth(),
            enabled = !isSaving && !isRefreshing && usernameValid &&
                (cleanEditedUsername != username || editedBio != bio)
        ) {
            if (isSaving) CircularProgressIndicator(Modifier.height(20.dp), strokeWidth = 2.dp)
            else Text("Save changes")
        }
        Spacer(Modifier.height(18.dp))
        Text("Account information", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        ProfileValue("Email", profile?.optString("email").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
        ProfileValue("Phone", profile?.optString("phoneNumber").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
        ProfileValue("Phone verified", if (profile?.optBoolean("phoneNumberVerified") == true) "Yes" else "No")
        ProfileValue("Account type", profile?.optString("accountType").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Standard" })
        ProfileValue("Date of birth", profile?.optString("dateOfBirth").orEmpty().takeUnless { it == "null" }.orEmpty().ifBlank { "Private" })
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

/** Only load profile media from trusted Cloudinary or Backblaze HTTPS delivery hosts. */
private fun safeProfileImageUrl(raw: String): String? {
    val value = raw.trim()
    if (value.isBlank() || value == "null") return null
    val uri = runCatching { java.net.URI(value) }.getOrNull() ?: return null
    return value.takeIf {
        val host = uri.host?.lowercase().orEmpty()
        uri.scheme.equals("https", ignoreCase = true) &&
            (host == "res.cloudinary.com" || host == "backblazeb2.com" || host.endsWith(".backblazeb2.com")) &&
            (uri.port == -1 || uri.port == 443) &&
            uri.userInfo == null && uri.fragment == null
    }
}
