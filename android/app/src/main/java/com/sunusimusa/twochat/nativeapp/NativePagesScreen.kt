package com.sunusimusa.twochat.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import coil.compose.AsyncImage
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun NativePagesScreen(
    state: NativePagesUiState,
    onRefresh: () -> Unit,
    onCreate: (String, String, String, String) -> Unit,
    onUpdate: (String, String, String, String, String) -> Unit,
    onDelete: (String) -> Unit,
    onPickImage: (String, String) -> Unit,
    onLoadInsights: (String) -> Unit,
    onCloseInsights: () -> Unit,
    onLoadFollowers: (String) -> Unit,
    onLoadMoreFollowers: (String) -> Unit,
    onCloseFollowers: () -> Unit,
    onLoadBlocks: (String) -> Unit,
    onCloseBlocks: () -> Unit,
    onBlockUser: (String, String) -> Unit,
    onUnblockUser: (String, String) -> Unit,
    onSubmitVerification: (String, String, List<String>, Boolean) -> Unit,
    onLoadVerifiedBadge: () -> Unit,
    onApplyVerifiedBadge: (String, String, List<String>) -> Unit,
    onPayVerifiedBadge: () -> Unit,
    onVerifyPayment: () -> Unit,
    onBack: () -> Unit
) {
    var creating by rememberSaveable { mutableStateOf(false) }
    var editing by remember { mutableStateOf<JSONObject?>(null) }
    var deleting by remember { mutableStateOf<JSONObject?>(null) }
    var name by rememberSaveable { mutableStateOf("") }
    var username by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    var verificationPage by remember { mutableStateOf<JSONObject?>(null) }
    var verificationReason by rememberSaveable { mutableStateOf("") }
    var verificationLinks by rememberSaveable { mutableStateOf("") }
    var badgeDialog by rememberSaveable { mutableStateOf(false) }
    var badgeName by rememberSaveable { mutableStateOf("") }
    var badgeReason by rememberSaveable { mutableStateOf("") }
    var badgeLinks by rememberSaveable { mutableStateOf("") }

    fun startCreate() {
        editing = null
        name = ""
        username = ""
        category = ""
        description = ""
        creating = true
    }
    fun startEdit(page: JSONObject) {
        editing = page
        name = page.optString("name")
        username = page.optString("username")
        category = page.optString("category")
        description = page.optString("description")
        creating = true
    }

    Column(
        Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = onBack) { Text("Back") }
            Text("Manage Pages", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            TextButton(onClick = onRefresh, enabled = !state.loading) { Text("Refresh") }
        }
        Text("You own ${state.pagesOwnedCount} of ${state.maxPages} Pages.")
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Personal Verified Badge", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                if (state.verifiedBadgeLoading) CircularProgressIndicator()
                val badge = state.verifiedBadge
                if (badge == null && !state.verifiedBadgeLoading) {
                    Text("Load your personal identity verification status.")
                    OutlinedButton(onClick = onLoadVerifiedBadge, enabled = !state.busy) { Text("Load badge status") }
                } else if (badge != null) {
                    val status = badge.optString("verificationStatus", "not_applied")
                    Text("Identity status: $status")
                    Text(if (badge.optBoolean("badgeActive")) "Badge active" else "Badge not active")
                    Text(if (badge.optString("plan") == "legacy_free_forever") "Legacy account: free forever." else "₦2,500 / 30 days after identity approval.")
                    when {
                        status == "not_applied" || status == "rejected" -> OutlinedButton(onClick = { badgeDialog = true }, enabled = !state.busy) { Text("Apply for personal badge") }
                        status == "pending" -> Text("Your identity application is awaiting admin review.")
                        status == "approved" && badge.optBoolean("eligibleForLegacyFree") -> Text("No payment is required for this legacy account.")
                        status == "approved" && badge.optBoolean("paymentRequired") && !badge.optBoolean("badgeActive") ->
                            Button(onClick = onPayVerifiedBadge, enabled = !state.busy) { Text("Pay ₦2,500 / 30 days") }
                    }
                }
                if (!state.checkoutReference.isNullOrBlank()) {
                    Text("After completing Paystack checkout, return here and confirm the payment.")
                    Button(onClick = onVerifyPayment, enabled = !state.busy) {
                        Text(if (state.busy) "Verifying…" else "Confirm payment")
                    }
                }
            }
        }
        if (state.error.isNotBlank()) Text(state.error, color = MaterialTheme.colorScheme.error)
        if (state.message.isNotBlank()) Text(state.message, color = MaterialTheme.colorScheme.primary)
        if (state.loading) CircularProgressIndicator()
        if (!creating) {
            Button(
                onClick = ::startCreate,
                enabled = !state.busy && state.pagesOwnedCount < state.maxPages,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Create a Page") }
            if (state.pagesOwnedCount >= state.maxPages) {
                Text("You have reached the current Page ownership limit. Delete a Page before creating another.")
            }
            if (!state.loading && state.pages.isEmpty()) Text("You have not created a Page yet.")
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.pages, key = { it.optString("id") }) { page ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            val coverUrl = safePageImageUrl(page.optString("cover"))
                            val avatarUrl = safePageImageUrl(page.optString("avatar"))
                            if (coverUrl != null) {
                                AsyncImage(
                                    model = coverUrl,
                                    contentDescription = "Page cover image",
                                    modifier = Modifier.fillMaxWidth().height(100.dp),
                                    contentScale = ContentScale.Crop
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                if (avatarUrl != null) {
                                    AsyncImage(
                                        model = avatarUrl,
                                        contentDescription = "Page avatar",
                                        modifier = Modifier.size(48.dp).clip(CircleShape),
                                        contentScale = ContentScale.Crop
                                    )
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(page.optString("name"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    Text("@${page.optString("username")} • ${page.optString("category")}")
                                }
                            }
                            Text("${page.optInt("followersCount")} followers")
                            Text("Status: ${page.optString("pageStatus", "active")}")
                            Text("Verification: ${page.optString("verificationStatus", "not_applied")}")
                            OutlinedButton(
                                onClick = {
                                    verificationPage = page
                                    verificationReason = ""
                                    verificationLinks = ""
                                },
                                enabled = !state.busy,
                                modifier = Modifier.fillMaxWidth()
                            ) { Text("Apply for Page verification") }
                            OutlinedButton(
                                onClick = {
                                    if (state.followersPageId == page.optString("id")) onCloseFollowers()
                                    else onLoadFollowers(page.optString("id"))
                                },
                                enabled = !state.followersLoading && !state.busy,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (state.followersPageId == page.optString("id")) "Hide followers" else "Manage followers")
                            }
                            if (state.followersPageId == page.optString("id")) {
                                Text("Followers (${state.followersTotal})", fontWeight = FontWeight.Bold)
                                if (state.followersLoading) CircularProgressIndicator()
                                if (!state.followersLoading && state.followers.isEmpty()) Text("No followers to display.")
                                state.followers.forEach { follower ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                                        Column(Modifier.weight(1f)) {
                                            Text(follower.optString("name", "2Chat user"), fontWeight = FontWeight.Medium)
                                            Text("@${follower.optString("username")}", style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                }
                                state.followers.forEach { follower ->
                                    TextButton(
                                        onClick = { onBlockUser(page.optString("id"), follower.optString("id")) },
                                        enabled = !state.busy
                                    ) { Text("Block ${follower.optString("username")} on this Page", color = MaterialTheme.colorScheme.error) }
                                }
                                if (state.followers.size < state.followersTotal) {
                                    OutlinedButton(
                                        onClick = { onLoadMoreFollowers(page.optString("id")) },
                                        enabled = !state.followersLoading && !state.busy,
                                        modifier = Modifier.fillMaxWidth()
                                    ) { Text(if (state.followersLoading) "Loading…" else "Load more followers (${state.followers.size}/${state.followersTotal})") }
                                } else if (state.followersTotal > 0) {
                                    Text("All ${state.followersTotal} followers loaded.", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    if (state.blocksPageId == page.optString("id")) onCloseBlocks()
                                    else onLoadBlocks(page.optString("id"))
                                },
                                enabled = !state.blocksLoading && !state.busy,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (state.blocksPageId == page.optString("id")) "Hide blocked users" else "Manage blocked users")
                            }
                            if (state.blocksPageId == page.optString("id")) {
                                Text("Blocked on this Page", fontWeight = FontWeight.Bold)
                                if (state.blocksLoading) CircularProgressIndicator()
                                if (!state.blocksLoading && state.blockedUsers.isEmpty()) Text("No users are blocked on this Page.")
                                state.blockedUsers.forEach { blocked ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Column(Modifier.weight(1f)) {
                                            Text(blocked.optString("name", "2Chat user"))
                                            Text("@${blocked.optString("username")}", style = MaterialTheme.typography.bodySmall)
                                        }
                                        TextButton(
                                            onClick = { onUnblockUser(page.optString("id"), blocked.optString("id")) },
                                            enabled = !state.busy
                                        ) { Text("Unblock") }
                                    }
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    if (state.insightsPageId == page.optString("id")) onCloseInsights()
                                    else onLoadInsights(page.optString("id"))
                                },
                                enabled = !state.insightsLoading && !state.busy,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (state.insightsPageId == page.optString("id")) "Hide Page insights" else "Page insights")
                            }
                            if (state.insightsPageId == page.optString("id")) {
                                if (state.insightsLoading) CircularProgressIndicator()
                                state.insights?.let { metrics ->
                                    Text("Followers: ${metrics.optInt("followers")}")
                                    Text("New followers (30 days): ${metrics.optInt("followersGained30d")}")
                                    Text("Published posts: ${metrics.optInt("posts")}")
                                    Text("Posts published (30 days): ${metrics.optInt("postsPublished30d")}")
                                    Text("Likes: ${metrics.optInt("likes")}")
                                    Text("Comments: ${metrics.optInt("comments")}")
                                    Text("Shares: ${metrics.optInt("shares")}")
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { onPickImage(page.optString("id"), "avatar") }, enabled = !state.busy) { Text("Change avatar") }
                                OutlinedButton(onClick = { onPickImage(page.optString("id"), "cover") }, enabled = !state.busy) { Text("Change cover") }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { startEdit(page) }, enabled = !state.busy) { Text("Edit") }
                                TextButton(onClick = { deleting = page }, enabled = !state.busy) { Text("Delete", color = MaterialTheme.colorScheme.error) }
                            }
                        }
                    }
                }
            }
        } else {
            Text(if (editing == null) "Create Page" else "Edit Page", style = MaterialTheme.typography.titleLarge)
            OutlinedTextField(value = name, onValueChange = { name = it.take(80) }, label = { Text("Page name") }, singleLine = true, modifier = Modifier.fillMaxWidth(), enabled = !state.busy)
            OutlinedTextField(value = username, onValueChange = { username = it.lowercase().filter { c -> c.isLetterOrDigit() || c in "._-" }.take(30) }, label = { Text("Page username") }, prefix = { Text("@") }, singleLine = true, modifier = Modifier.fillMaxWidth(), enabled = !state.busy)
            OutlinedTextField(value = category, onValueChange = { category = it.take(60) }, label = { Text("Category") }, singleLine = true, modifier = Modifier.fillMaxWidth(), enabled = !state.busy)
            OutlinedTextField(value = description, onValueChange = { description = it.take(2000) }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth(), minLines = 3, enabled = !state.busy)
            Text("Page username must be unique. You can edit these details later.")
            Button(
                onClick = {
                    val current = editing
                    if (current == null) onCreate(name, username, category, description)
                    else onUpdate(current.optString("id"), name, username, category, description)
                    creating = false
                    editing = null
                },
                enabled = !state.busy && name.trim().length >= 2 && username.trim().length >= 3 && category.trim().length >= 2,
                modifier = Modifier.fillMaxWidth()
            ) { Text(if (state.busy) "Saving…" else if (editing == null) "Create Page" else "Save changes") }
            OutlinedButton(onClick = { creating = false; editing = null }, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) { Text("Cancel") }
        }
    }

    if (badgeDialog) {
        AlertDialog(
            onDismissRequest = { if (!state.busy) badgeDialog = false },
            title = { Text("Personal identity verification") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Submit your identity details for admin review. Payment is only available after approval and does not guarantee approval.")
                    OutlinedTextField(value = badgeName, onValueChange = { badgeName = it.take(120) }, label = { Text("Full legal name") }, enabled = !state.busy)
                    OutlinedTextField(value = badgeReason, onValueChange = { badgeReason = it.take(1000) }, label = { Text("Why should this account be verified? (20+ characters)") }, minLines = 3, enabled = !state.busy)
                    OutlinedTextField(value = badgeLinks, onValueChange = { badgeLinks = it.take(3000) }, label = { Text("Public links (one per line, max 5)") }, minLines = 2, enabled = !state.busy)
                }
            },
            confirmButton = {
                TextButton(
                    enabled = !state.busy && badgeName.trim().length >= 3 && badgeReason.trim().length >= 20,
                    onClick = {
                        onApplyVerifiedBadge(badgeName, badgeReason, badgeLinks.lines().map { it.trim() }.filter { it.isNotEmpty() })
                        badgeDialog = false
                    }
                ) { Text("Submit for review") }
            },
            dismissButton = { TextButton(onClick = { badgeDialog = false }, enabled = !state.busy) { Text("Cancel") } }
        )
    }

    verificationPage?.let { page ->
        AlertDialog(
            onDismissRequest = { if (!state.busy) verificationPage = null },
            title = { Text("Verify ${page.optString("name")}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Free: submit for admin review. Paid: ₦5,000 for 30 days. Both options require evidence; payment does not guarantee approval.")
                    OutlinedTextField(
                        value = verificationReason,
                        onValueChange = { verificationReason = it.take(1000) },
                        label = { Text("Reason (minimum 20 characters)") },
                        minLines = 3,
                        enabled = !state.busy
                    )
                    OutlinedTextField(
                        value = verificationLinks,
                        onValueChange = { verificationLinks = it.take(3000) },
                        label = { Text("Public evidence links (one per line, maximum 5)") },
                        minLines = 2,
                        enabled = !state.busy
                    )
                }
            },
            confirmButton = {
                Column {
                    TextButton(
                        enabled = !state.busy && verificationReason.trim().length >= 20,
                        onClick = {
                            onSubmitVerification(page.optString("id"), verificationReason, verificationLinks.lines().map { it.trim() }.filter { it.isNotEmpty() }, false)
                            verificationPage = null
                        }
                    ) { Text("Submit free review") }
                    TextButton(
                        enabled = !state.busy && verificationReason.trim().length >= 20 && verificationLinks.lines().any { it.trim().isNotEmpty() },
                        onClick = {
                            onSubmitVerification(page.optString("id"), verificationReason, verificationLinks.lines().map { it.trim() }.filter { it.isNotEmpty() }, true)
                            verificationPage = null
                        }
                    ) { Text(if (state.busy) "Please wait…" else "Pay ₦5,000 / 30 days") }
                }
            },
            dismissButton = { TextButton(onClick = { verificationPage = null }, enabled = !state.busy) { Text("Cancel") } }
        )
    }

    deleting?.let { page ->
        AlertDialog(
            onDismissRequest = { if (!state.busy) deleting = null },
            title = { Text("Delete Page?") },
            text = { Text("This will delete ${page.optString("name")} and remove its followers. This action cannot be undone from this screen.") },
            confirmButton = {
                TextButton(onClick = { onDelete(page.optString("id")); deleting = null }, enabled = !state.busy) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { deleting = null }, enabled = !state.busy) { Text("Cancel") } }
        )
    }
}

private fun safePageImageUrl(value: String): String? =
    value.trim().takeIf { it.startsWith("https://", ignoreCase = true) && it.length <= 2048 }
