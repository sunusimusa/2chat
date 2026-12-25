package com.sunusimusa.twochat.nativeapp

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal enum class NativeExploreTab { People, Pages, Shorts }
internal data class NativeExploreUiState(
    val query: String = "", val tab: NativeExploreTab = NativeExploreTab.People,
    val people: List<JSONObject> = emptyList(), val pages: List<JSONObject> = emptyList(), val shorts: List<JSONObject> = emptyList(), val selectedPage: JSONObject? = null,
    val loading: Boolean = false, val loadingMore: Boolean = false, val hasMore: Boolean = false, val nextPage: Int = 2, val busyId: String = "", val error: String = "", val message: String = ""
)
internal class NativeExploreViewModel : ViewModel() {
    private val mutableState = MutableStateFlow(NativeExploreUiState())
    val state = mutableState.asStateFlow()
    private var searchJob: Job? = null
    private var generation = 0L

    fun setQuery(value: String, token: String) {
        val query = value.take(80)
        searchJob?.cancel()
        val request = ++generation
        val tab = mutableState.value.tab
        mutableState.value = mutableState.value.copy(
            query = query, people = emptyList(), pages = emptyList(), shorts = emptyList(),
            loading = query.trim().length >= 2 || query.isBlank(), loadingMore = false,
            hasMore = false, nextPage = 2, error = "", message = ""
        )
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            delay(350)
            search(request, query, tab, token)
        }
    }
    fun selectTab(tab: NativeExploreTab, token: String) {
        if (mutableState.value.tab == tab) return
        mutableState.value = mutableState.value.copy(tab = tab, people = if (tab == NativeExploreTab.People) mutableState.value.people else mutableState.value.people, pages = if (tab == NativeExploreTab.Pages) emptyList() else mutableState.value.pages, shorts = if (tab == NativeExploreTab.Shorts) emptyList() else mutableState.value.shorts, loading = false, loadingMore = false, hasMore = false, nextPage = 2, error = "", message = "")
        searchJob?.cancel()
        val request = ++generation
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) { search(request, mutableState.value.query, tab, token) }
    }
    fun refresh(token: String) {
        searchJob?.cancel()
        val request = ++generation
        val snapshot = mutableState.value
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) { search(request, snapshot.query, snapshot.tab, token) }
    }
    private suspend fun search(request: Long, query: String, tab: NativeExploreTab, token: String, page: Int = 1, append: Boolean = false) {
        if (token.isBlank()) return
        if (query.isNotBlank() && query.trim().length < 2) {
            if (request == generation) mutableState.value = mutableState.value.copy(people = emptyList(), pages = emptyList(), shorts = emptyList(), loading = false)
            return
        }
        mutableState.value = mutableState.value.copy(loading = !append, loadingMore = append, error = "")
        try {
            val result = withContext(Dispatchers.IO) {
                when (tab) {
                    NativeExploreTab.People -> if (query.isBlank()) NativeAuthApi.discoverPeople(token, page) else NativeAuthApi.searchPeople(query.trim(), token, page)
                    NativeExploreTab.Pages -> NativeAuthApi.discoverPages(query.trim(), token, page)
                    NativeExploreTab.Shorts -> if (query.trim().length >= 2) NativeAuthApi.searchShorts(query.trim(), token, page) else NativeStatusFeedResult(emptyList(), "Enter at least 2 characters to search Shorts.", true, 200)
                }
            }
            if (request != generation) return
            val existing = when (tab) { NativeExploreTab.People -> mutableState.value.people; NativeExploreTab.Pages -> mutableState.value.pages; NativeExploreTab.Shorts -> mutableState.value.shorts }
            val merged = if (append) (existing + result.statuses).distinctBy { it.optString("_id").ifBlank { it.optString("id", it.optString("username")) } } else result.statuses
            mutableState.value = mutableState.value.copy(
                people = if (tab == NativeExploreTab.People && result.success) merged else if (tab == NativeExploreTab.People && !append) emptyList() else mutableState.value.people,
                pages = if (tab == NativeExploreTab.Pages && result.success) merged else if (tab == NativeExploreTab.Pages && !append) emptyList() else mutableState.value.pages,
                shorts = if (tab == NativeExploreTab.Shorts && result.success) merged else if (tab == NativeExploreTab.Shorts && !append) emptyList() else mutableState.value.shorts,
                loading = false, loadingMore = false, hasMore = result.success && (result.hasMore ?: (result.statuses.size >= 20)), nextPage = page + 1,
                error = if (result.success) "" else result.message
            )
        } catch (cancelled: CancellationException) { throw cancelled }
        catch (error: Exception) {
            if (request == generation) mutableState.value = mutableState.value.copy(loading = false, loadingMore = false, error = error.message ?: "Explore search failed.")
        }
    }
    fun loadMore(token: String) {
        val snapshot = mutableState.value
        if (snapshot.loading || snapshot.loadingMore || !snapshot.hasMore || token.isBlank()) return

        // Lock pagination synchronously before launching the coroutine. This
        // prevents rapid repeated taps from starting duplicate page requests.
        mutableState.value = snapshot.copy(loadingMore = true, error = "")
        val request = generation
        searchJob?.cancel()
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            search(request, snapshot.query, snapshot.tab, token, snapshot.nextPage, append = true)
        }
    }
    fun openPage(username: String, token: String) {
        if (username.isBlank() || token.isBlank()) return
        searchJob?.cancel()
        val request = ++generation
        mutableState.value = mutableState.value.copy(loading = true, loadingMore = false, hasMore = false, error = "", selectedPage = null)
        searchJob = viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            try {
                val result = withContext(Dispatchers.IO) { NativeAuthApi.getPageByUsername(username, token) }
                if (request != generation) return@launch
                mutableState.value = mutableState.value.copy(
                    loading = false,
                    selectedPage = if (result.success) runCatching { JSONObject(result.message) }.getOrNull() else null,
                    error = if (result.success) "" else result.message
                )
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (request == generation) mutableState.value = mutableState.value.copy(
                    loading = false, selectedPage = null,
                    error = error.message ?: "Unable to open this Page."
                )
            }
        }
    }

    fun closePage() {
        generation++
        searchJob?.cancel()
        mutableState.value = mutableState.value.copy(selectedPage = null, loading = false, loadingMore = false, error = "")
    }
    fun toggleFollowPerson(username: String, token: String) = performAction("person:$username", token) { NativeAuthApi.toggleFollow(username, token) }
    fun toggleFollowPage(pageId: String, following: Boolean, token: String) = performAction("page:$pageId", token) {
        if (following) NativeAuthApi.unfollowPage(pageId, token) else NativeAuthApi.followPage(pageId, token)
    }
    private fun performAction(id: String, token: String, action: suspend () -> NativeActionResult) {
        if (mutableState.value.busyId.isNotBlank() || token.isBlank()) return
        val request = generation
        mutableState.value = mutableState.value.copy(busyId = id, error = "", message = "")
        viewModelScope.launch(NativeAuthApi.requestSessionContext()) {
            val result = try { withContext(Dispatchers.IO) { action() } }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { NativeActionResult(error.message ?: "Action failed.", false, -1) }
            if (request != generation) return@launch
            mutableState.value = mutableState.value.copy(busyId = "", message = if (result.success) result.message else "", error = if (result.success) "" else result.message)
            if (result.success) refresh(token)
        }
    }
    fun clear() { generation++; searchJob?.cancel(); mutableState.value = NativeExploreUiState() }
}
