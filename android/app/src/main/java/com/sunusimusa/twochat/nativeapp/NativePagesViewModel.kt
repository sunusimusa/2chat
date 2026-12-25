package com.sunusimusa.twochat.nativeapp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal data class NativePagesUiState(
    val pages: List<JSONObject> = emptyList(),
    val pagesOwnedCount: Int = 0,
    val maxPages: Int = 5,
    val loading: Boolean = false,
    val insightsPageId: String? = null,
    val insights: JSONObject? = null,
    val insightsLoading: Boolean = false,
    val followersPageId: String? = null,
    val followers: List<JSONObject> = emptyList(),
    val followersTotal: Int = 0,
    val followersPage: Int = 0,
    val followersLimit: Int = 25,
    val followersLoading: Boolean = false,
    val blocksPageId: String? = null,
    val blockedUsers: List<JSONObject> = emptyList(),
    val blocksLoading: Boolean = false,
    val verificationPageId: String? = null,
    val checkoutUrl: String? = null,
    val checkoutReference: String? = null,
    val verifiedBadge: JSONObject? = null,
    val verifiedBadgeLoading: Boolean = false,
    val busy: Boolean = false,
    val message: String = "",
    val error: String = ""
)

internal class NativePagesViewModel(
    private val repository: NativePagesRepository = NativePagesRepository()
) : ViewModel() {
    private val mutableState = MutableStateFlow(NativePagesUiState())
    val state: StateFlow<NativePagesUiState> = mutableState.asStateFlow()
    private var generation = 0L
    private var sessionGeneration = 0L
    private var insightsGeneration = 0L
    private var followersGeneration = 0L
    private var blocksGeneration = 0L

    fun load(token: String) {
        if (token.isBlank()) {
            mutableState.value = mutableState.value.copy(loading = false, error = "Sign in to manage Pages.")
            return
        }
        val request = ++generation
        mutableState.value = mutableState.value.copy(loading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.load(token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativePageListResult(emptyList(), 0, 5, error.message ?: "Unable to load your Pages.", false, -1)
            }
            if (request != generation) return@launch
            mutableState.value = if (result.success) {
                mutableState.value.copy(
                    pages = result.pages,
                    pagesOwnedCount = result.pagesOwnedCount,
                    maxPages = result.maxPages.coerceAtLeast(1),
                    loading = false,
                    error = ""
                )
            } else {
                mutableState.value.copy(loading = false, error = result.message)
            }
        }
    }

    fun loadInsights(pageId: String, token: String) {
        if (pageId.isBlank() || token.isBlank()) return
        val request = ++insightsGeneration
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(
            insightsPageId = pageId,
            insights = null,
            insightsLoading = true,
            error = ""
        )
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getPageInsights(pageId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Unable to load Page insights.", false, -1)
            }
            if (request != insightsGeneration || session != sessionGeneration) return@launch
            val metrics = if (result.success) runCatching { JSONObject(result.message) }.getOrNull() else null
            mutableState.value = mutableState.value.copy(
                insights = metrics,
                insightsLoading = false,
                error = if (metrics == null) result.message.ifBlank { "Unable to read Page insights." } else ""
            )
        }
    }

    fun loadFollowers(pageId: String, token: String) {
        if (pageId.isBlank() || token.isBlank()) return
        val request = ++followersGeneration
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(
            followersPageId = pageId, followers = emptyList(), followersTotal = 0,
            followersPage = 0, followersLimit = 25, followersLoading = true, error = ""
        )
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getPageFollowers(pageId, 1, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativePageFollowersResult(emptyList(), 0, 1, 25, error.message ?: "Unable to load Page followers.", false, -1)
            }
            if (request != followersGeneration || session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                followers = result.followers, followersTotal = result.total,
                followersPage = if (result.success) result.page else 0,
                followersLimit = result.limit.coerceAtLeast(1), followersLoading = false,
                error = if (result.success) "" else result.message
            )
        }
    }

    fun loadMoreFollowers(pageId: String, token: String) {
        val current = mutableState.value
        if (pageId.isBlank() || token.isBlank() || current.followersPageId != pageId ||
            current.followersLoading || current.followers.size >= current.followersTotal) return
        val nextPage = current.followersPage + 1
        val request = followersGeneration
        val session = sessionGeneration
        mutableState.value = current.copy(followersLoading = true, error = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getPageFollowers(pageId, nextPage, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativePageFollowersResult(emptyList(), current.followersTotal, nextPage, current.followersLimit,
                    error.message ?: "Unable to load more Page followers.", false, -1)
            }
            if (request != followersGeneration || session != sessionGeneration || mutableState.value.followersPageId != pageId) return@launch
            val latest = mutableState.value
            val merged = if (result.success) (latest.followers + result.followers).distinctBy { it.optString("id") } else latest.followers
            mutableState.value = latest.copy(
                followers = merged, followersTotal = if (result.success) result.total else latest.followersTotal,
                followersPage = if (result.success) result.page else latest.followersPage,
                followersLimit = if (result.success) result.limit.coerceAtLeast(1) else latest.followersLimit,
                followersLoading = false, error = if (result.success) "" else result.message
            )
        }
    }

    fun loadBlocks(pageId: String, token: String) {
        if (pageId.isBlank() || token.isBlank()) return
        val request = ++blocksGeneration
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(
            blocksPageId = pageId, blockedUsers = emptyList(), blocksLoading = true, error = ""
        )
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getPageBlocks(pageId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeStatusFeedResult(emptyList(), error.message ?: "Unable to load blocked users.", false, -1)
            }
            if (request != blocksGeneration || session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                blockedUsers = result.statuses, blocksLoading = false,
                error = if (result.success) "" else result.message
            )
        }
    }

    fun unblockUser(pageId: String, userId: String, token: String) {
        if (pageId.isBlank() || userId.isBlank() || token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.unblockUserOnPage(pageId, userId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Unable to unblock user.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) "User unblocked from this Page." else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) loadBlocks(pageId, token)
        }
    }

    fun blockUser(pageId: String, userId: String, token: String) {
        if (pageId.isBlank() || userId.isBlank() || token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.blockUserOnPage(pageId, userId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Unable to block user on Page.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) "User blocked on this Page only." else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) {
                loadFollowers(pageId, token)
                loadBlocks(pageId, token)
                load(token)
            }
        }
    }

    fun closeBlocks() {
        blocksGeneration++
        mutableState.value = mutableState.value.copy(
            blocksPageId = null, blockedUsers = emptyList(), blocksLoading = false
        )
    }

    fun closeFollowers() {
        followersGeneration++
        mutableState.value = mutableState.value.copy(
            followersPageId = null, followers = emptyList(), followersTotal = 0, followersPage = 0, followersLimit = 25, followersLoading = false
        )
    }

    fun closeInsights() {
        insightsGeneration++
        mutableState.value = mutableState.value.copy(insightsPageId = null, insights = null, insightsLoading = false)
    }

    fun create(name: String, username: String, category: String, description: String, token: String) {
        val validation = NativePageInputPolicy.validate(name, username, category)
        if (validation != null) {
            mutableState.value = mutableState.value.copy(error = validation, message = "")
            return
        }
        if (token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.create(name, username, category, description, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not create Page.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun update(pageId: String, name: String, username: String, category: String, description: String, token: String) {
        val validation = NativePageInputPolicy.validate(name, username, category)
        if (pageId.isBlank() || validation != null) {
            mutableState.value = mutableState.value.copy(error = validation ?: "Page ID is missing.", message = "")
            return
        }
        if (token.isBlank() || mutableState.value.busy) return
        val payload = JSONObject()
            .put("name", name.trim())
            .put("username", username.trim())
            .put("category", category.trim())
            .put("description", description.trim())
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.update(pageId, payload, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not update Page.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun uploadImage(pageId: String, field: String, bytes: ByteArray, mimeType: String, fileName: String, token: String) {
        if (pageId.isBlank() || token.isBlank() || mutableState.value.busy) return
        if (field !in setOf("avatar", "cover") || bytes.isEmpty() || bytes.size > 5 * 1024 * 1024 ||
            mimeType !in setOf("image/jpeg", "image/png", "image/webp")
        ) {
            mutableState.value = mutableState.value.copy(error = "Choose a JPEG, PNG or WebP image up to 5 MB.", message = "")
            return
        }
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.uploadImage(pageId, field, bytes, mimeType, fileName, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not upload Page image.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun delete(pageId: String, token: String) {
        if (pageId.isBlank() || token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { repository.delete(pageId, token) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                NativeActionResult(error.message ?: "Could not delete Page.", false, -1)
            }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) load(token)
        }
    }

    fun loadVerifiedBadge(token: String) {
        if (token.isBlank()) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(verifiedBadgeLoading = true)
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.getVerifiedBadgeStatus(token) }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Unable to load badge status.", false, -1) }
            if (session != sessionGeneration) return@launch
            val body = if (result.success) runCatching { JSONObject(result.message) }.getOrNull() else null
            mutableState.value = mutableState.value.copy(
                verifiedBadge = body?.optJSONObject("verifiedBadge"),
                verifiedBadgeLoading = false,
                error = if (result.success) "" else result.message
            )
        }
    }

    fun submitVerifiedBadgeApplication(fullName: String, reason: String, links: List<String>, token: String) {
        if (token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.applyForVerifiedBadge(fullName, reason, links, token) }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Application failed.", false, -1) }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) loadVerifiedBadge(token)
        }
    }

    fun initializeVerifiedBadgePayment(token: String) {
        if (token.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "", checkoutUrl = null, checkoutReference = null, verificationPageId = null)
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) { NativeAuthApi.initializeVerifiedBadgePayment(token) }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeAuthApi.NativePaymentInitResult(null, error.message ?: "Payment initialization failed.", false, -1) }
            if (session != sessionGeneration) return@launch
            val url = result.payment?.optString("authorizationUrl").orEmpty()
            mutableState.value = mutableState.value.copy(
                busy = false,
                checkoutUrl = url.takeIf { result.success && NativeAuthApi.NativeVerificationInputPolicy.isTrustedPaystackCheckout(it) },
                checkoutReference = result.payment?.optString("reference")?.takeIf { result.success && !it.isNullOrBlank() },
                verificationPageId = null,
                message = if (result.success) "Opening secure Paystack checkout…" else "",
                error = if (result.success) "" else result.message
            )
        }
    }

    fun submitPageVerification(pageId: String, reason: String, links: List<String>, paid: Boolean, token: String) {
        if (pageId.isBlank() || token.isBlank() || mutableState.value.busy) return
        if (reason.trim().length < 20) {
            mutableState.value = mutableState.value.copy(error = "Reason must be at least 20 characters.", message = "")
            return
        }
        if (links.size > 5) {
            mutableState.value = mutableState.value.copy(error = "Use no more than five public evidence links.", message = "")
            return
        }
        val session = sessionGeneration
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "", checkoutUrl = null, checkoutReference = null)
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            if (paid) {
                val result = try {
                    withContext(Dispatchers.IO) { NativeAuthApi.initializePageVerificationPayment(pageId, reason, links, token) }
                } catch (cancelled: CancellationException) { throw cancelled }
                catch (error: Exception) { NativeAuthApi.NativePaymentInitResult(null, error.message ?: "Payment initialization failed.", false, -1) }
                if (session != sessionGeneration) return@launch
                val url = result.payment?.optString("authorizationUrl").orEmpty()
                mutableState.value = mutableState.value.copy(
                    busy = false,
                    checkoutUrl = url.takeIf { result.success && NativeAuthApi.NativeVerificationInputPolicy.isTrustedPaystackCheckout(it) },
                checkoutReference = result.payment?.optString("reference")?.takeIf { result.success && !it.isNullOrBlank() },
                    verificationPageId = pageId.takeIf { result.success },
                    message = if (result.success) "Opening secure Paystack checkout…" else "",
                    error = if (result.success) "" else result.message
                )
            } else {
                val result = try {
                    withContext(Dispatchers.IO) { NativeAuthApi.applyForPageVerification(pageId, reason, links, token) }
                } catch (cancelled: CancellationException) { throw cancelled }
                catch (error: Exception) { NativeActionResult(error.message ?: "Application failed.", false, -1) }
                if (session != sessionGeneration) return@launch
                mutableState.value = mutableState.value.copy(
                    busy = false,
                    verificationPageId = null,
                    message = if (result.success) result.message.ifBlank { "Page verification application submitted for review." } else "",
                    error = if (result.success) "" else result.message
                )
                if (result.success) load(token)
            }
        }
    }

    fun verifyCheckoutPayment(token: String) {
        val reference = mutableState.value.checkoutReference.orEmpty()
        if (token.isBlank() || reference.isBlank() || mutableState.value.busy) return
        val session = sessionGeneration
        val isPagePayment = mutableState.value.verificationPageId != null
        val pageId = mutableState.value.verificationPageId
        mutableState.value = mutableState.value.copy(busy = true, error = "", message = "Verifying payment with Paystack…")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try {
                withContext(Dispatchers.IO) {
                    if (isPagePayment) NativeAuthApi.verifyPageVerificationPayment(reference, token)
                    else NativeAuthApi.verifyVerifiedBadgePayment(reference, token)
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Unable to verify payment.", false, -1) }
            if (session != sessionGeneration) return@launch
            mutableState.value = mutableState.value.copy(
                busy = false,
                checkoutReference = if (result.success) null else reference,
                verificationPageId = if (result.success) null else pageId,
                message = if (result.success) result.message else "",
                error = if (result.success) "" else result.message
            )
            if (result.success) {
                load(token)
                loadVerifiedBadge(token)
            }
        }
    }

    fun checkoutLaunched() {
        mutableState.value = mutableState.value.copy(checkoutUrl = null)
    }

    fun reportError(message: String) {
        mutableState.value = mutableState.value.copy(busy = false, error = message, message = "")
    }

    fun clear() {
        generation++
        sessionGeneration++
        insightsGeneration++
        followersGeneration++
        blocksGeneration++
        mutableState.value = NativePagesUiState()
    }
}

internal object NativePageInputPolicy {
    private val handlePattern = Regex("^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])$")
    private val reserved = setOf("admin", "api", "support", "help", "settings", "login", "register", "pages", "page", "www", "2chat")

    fun validate(name: String, username: String, category: String): String? {
        if (name.trim().length !in 2..80) return "Page name must be 2–80 characters."
        val handle = username.trim().lowercase()
        if (handle.length !in 3..30 || !handlePattern.matches(handle) || handle in reserved) {
            return "Choose a valid Page username (3–30 letters, numbers, dots, underscores or hyphens)."
        }
        if (category.trim().length !in 2..60) return "Page category must be 2–60 characters."
        return null
    }
}

internal class NativePagesRepository {
    fun load(token: String) = NativeAuthApi.getMyPages(token)
    fun create(name: String, username: String, category: String, description: String, token: String) =
        NativeAuthApi.createPage(name, username, category, description, token)
    fun update(pageId: String, payload: JSONObject, token: String) = NativeAuthApi.updatePage(pageId, payload, token)
    fun delete(pageId: String, token: String) = NativeAuthApi.deletePage(pageId, token)
    fun uploadImage(pageId: String, field: String, bytes: ByteArray, mimeType: String, fileName: String, token: String) =
        NativeAuthApi.uploadPageImage(pageId, field, bytes, mimeType, fileName, token)
}
