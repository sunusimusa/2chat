// =====================================================
// 2CHAT HOME
// =====================================================


// Refresh the reward indicator on Home load, after posting, and when returning to Home.
document.addEventListener("DOMContentLoaded", updateHomeDataRewardBadge);
window.addEventListener("focus", updateHomeDataRewardBadge);
setInterval(updateHomeDataRewardBadge, 60000);


// =====================================================
// CURRENT USER
// =====================================================

let user = null;

try {

    user =
        JSON.parse(
            localStorage.getItem("user")
        );

} catch (err) {

    console.error(
        "USER PARSE ERROR:",
        err
    );

}


if (!user) {

    location.href =
        "/login.html";

}

// =====================================================
// AUTHENTICATED API HEADERS
// =====================================================

function getAuthHeaders(extraHeaders = {}) {

    const token = localStorage.getItem("token");

    return {
        ...extraHeaders,
        ...(token ? {
            "Authorization": "Bearer " + token
        } : {})
    };

}


// =====================================================
// UNREAD CHAT PEOPLE BADGE
// Counts distinct chat partners with unread incoming messages.
// =====================================================

async function updateChatsUnreadBadge() {
    const badge = document.getElementById("chatsUnreadBadge");
    if (!badge || !user || !user.username) return;

    try {
        const response = await fetch(
            "/api/messages/list/" + encodeURIComponent(user.username),
            { headers: getAuthHeaders() }
        );
        if (!response.ok) return;

        const data = await response.json();
        if (!data.success || !Array.isArray(data.chats)) return;

        const count = Number.isFinite(Number(data.unreadPeople))
            ? Number(data.unreadPeople)
            : data.chats.filter(chat => Number(chat.unread) > 0).length;

        badge.textContent = count > 99 ? "99+" : String(count);
        badge.hidden = count <= 0;
    } catch (error) {
        console.warn("Unread chat badge refresh failed:", error);
    }
}

updateChatsUnreadBadge();
window.addEventListener("focus", updateChatsUnreadBadge);
setInterval(updateChatsUnreadBadge, 20000);

// =====================================================
// CREATE POST AVATAR
// =====================================================

const createPostAvatar =
    document.getElementById("createPostAvatar");

if (createPostAvatar && user) {
    createPostAvatar.src = user.avatar || "/images/default.png";
}

// Always use the server's current Personal Verification decision rather than
// trusting a possibly stale localStorage user object.
(async function loadHomePersonalVerification() {
    if (!user || !user.username) return;
    try {
        const response = await fetch(
            "/api/users/profile/" + encodeURIComponent(user.username),
            { headers: getAuthHeaders() }
        );
        const result = await response.json();
        if (!response.ok || !result.success || !result.user) return;

        user.verifiedBadgeActive = result.user.verifiedBadgeActive === true;
        if (createPostAvatar) {
            const avatarWrap = createPostAvatar.closest(".create-avatar");
            if (avatarWrap) {
                let mark = avatarWrap.querySelector(".verified-avatar-mark");
                if (user.verifiedBadgeActive && !mark) {
                    mark = document.createElement("span");
                    mark.className = "verified-avatar-mark";
                    mark.title = "Verified account";
                    mark.setAttribute("aria-label", "Verified account");
                    mark.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
                    avatarWrap.appendChild(mark);
                } else if (!user.verifiedBadgeActive && mark) {
                    mark.remove();
                }
            }
        }
        // Re-render the status strip now that the authenticated badge state is known.
        if (typeof loadStatusBar === "function") await loadStatusBar();
    } catch (error) {
        console.error("HOME PERSONAL VERIFICATION LOAD ERROR:", error);
    }
})();

// =====================================================
// USER NAME
// =====================================================

const userName =
    document.getElementById(
        "userName"
    );

if (userName) {

    userName.innerText =
        user.username || "User";

}


// =====================================================
// PROFILE
// =====================================================

function goProfile(){

    location.href =
        "/profile.html";

}


// =====================================================
// CHAT
// =====================================================

function goChat(){

    location.href =
        "/chat.html";

}


function goMessenger(){

    location.href =
        "/messenger.html";

}


// =====================================================
// LOGOUT
// =====================================================

function logout(){

    localStorage.clear();

    location.href =
        "/login.html";

}


// =====================================================
// MENU
// =====================================================

function openMenu(){

    const menu =
        document.getElementById(
            "sideMenu"
        );

    const overlay =
        document.getElementById(
            "menuOverlay"
        );

    if(menu){

        menu.classList.add(
            "active"
        );

    }

    if(overlay){

        overlay.classList.add(
            "active"
        );

    }

}


function closeMenu(){

    const menu =
        document.getElementById(
            "sideMenu"
        );

    const overlay =
        document.getElementById(
            "menuOverlay"
        );

    if(menu){

        menu.classList.remove(
            "active"
        );

    }

    if(overlay){

        overlay.classList.remove(
            "active"
        );

    }

}


// =====================================================
// SEARCH
// =====================================================

function openSearch(){

    const panel =
        document.getElementById(
            "searchPanel"
        );

    const input =
        document.getElementById(
            "searchInput"
        );

    if(!panel){

        return;

    }

    panel.classList.add(
        "active"
    );

    if(input){

        setTimeout(
            () => input.focus(),
            100
        );

    }

}


function closeSearch(){

    const panel =
        document.getElementById(
            "searchPanel"
        );

    if(panel){

        panel.classList.remove(
            "active"
        );

    }

}


function performSearch(){

    const input =
        document.getElementById(
            "searchInput"
        );

    if(!input){

        return;

    }

    const query =
        input.value.trim();

    if(!query){

        return;

    }

    location.href =
        "/search.html?type=users&q=" +
        encodeURIComponent(query);

}


// =====================================================
// FOCUS CREATE POST
// =====================================================

function focusCreatePost(){

    const postText =
        document.getElementById(
            "postText"
        );

    if(postText){

        postText.focus();

        window.scrollTo({
            top:0,
            behavior:"smooth"
        });

    }

}


// =====================================================
// DATA REWARDS ENTRY (COMING SOON)
// =====================================================

function openDataRewards() {
    location.href = "/data-rewards.html";
}

// Show a red badge when one or more daily reward boxes are ready to claim.
async function updateHomeDataRewardBadge() {
    const badge = document.getElementById("dataRewardBadge");
    if (!badge) return;

    try {
        const response = await fetch("/api/data-rewards/status", {
            headers: getAuthHeaders()
        });
        if (!response.ok) throw new Error("Unable to load rewards status.");

        const result = await response.json();
        if (!result.success || !result.rewards) throw new Error("Invalid rewards response.");

        const boxes = result.rewards.boxes || {};
        const readyCount = Object.values(boxes).filter(box =>
            box && box.complete && !box.claimed
        ).length;

        if (readyCount > 0) {
            badge.textContent = readyCount > 9 ? "9+" : String(readyCount);
            badge.hidden = false;
            badge.title = readyCount + " Data Reward box" + (readyCount === 1 ? "" : "es") + " ready to claim";
            badge.setAttribute("aria-label", badge.title);
        } else {
            badge.hidden = true;
            badge.textContent = "";
            badge.removeAttribute("title");
            badge.removeAttribute("aria-label");
        }
    } catch (error) {
        // Keep Home usable if the rewards endpoint is temporarily unavailable.
        console.warn("HOME DATA REWARD BADGE:", error.message);
    }
}




// =====================================================
// COMMENT POST
// =====================================================

async function commentPost(postId){

    const input =
        document.getElementById(
            `comment-${postId}`
        );

    if(!input){

        return;

    }

    const text =
        input.value.trim();

    if(text === ""){

        return;

    }

    try{

        const res =
            await fetch(
                "/api/posts/comment",
                {
                    method:"PUT",

                    headers: getAuthHeaders({
    "Content-Type": "application/json"
}),

                    body:JSON.stringify({
                        postId,
                        username:
                            user.username,
                        text
                    })
                }
            );


        const data =
            await res.json();


        if(data.success){

            input.value = "";

            loadPosts();

        }else{

            alert(
                data.message ||
                "Comment failed."
            );

        }

    }catch(err){

        console.error(
            "COMMENT ERROR:",
            err
        );

        alert(
            "Failed to comment."
        );

    }

}


// =====================================================
// REPLY TO COMMENT
// =====================================================

function toggleReplyForm(postId, commentId) {

    const form = document.getElementById(
        `replyForm-${postId}-${commentId}`
    );

    if (!form) return;

    form.style.display =
        form.style.display === "flex" ? "none" : "flex";

    const input = form.querySelector("input");

    if (input && form.style.display === "flex") {
        input.focus();
    }
}


async function replyToComment(postId, commentId) {

    const input = document.getElementById(
        `replyInput-${postId}-${commentId}`
    );

    if (!input) return;

    const text = input.value.trim();

    if (!text) return;

    try {

        const res = await fetch("/api/posts/reply", {
            method: "PUT",
            headers: getAuthHeaders({
                "Content-Type": "application/json"
            }),
            body: JSON.stringify({
                postId,
                commentId,
                text
            })
        });

        const data = await res.json();

        lastHomePostsRefresh = Date.now();

        if (data.success) {
            loadPosts();
        } else {
            alert(data.message || "Reply failed.");
        }

    } catch (err) {
        console.error("REPLY ERROR:", err);
        alert("Failed to send reply.");
    }
}


// =====================================================
// EDIT POST
// =====================================================

let editingPostId = null;

function editPost(postId, currentText) {
    editingPostId = postId;
    const modal = document.getElementById("editPostModal");
    const input = document.getElementById("editPostInput");
    if (!modal || !input) return;

    input.value = currentText || "";
    updateEditPostCounter();
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("edit-post-modal-open");
    setTimeout(() => input.focus(), 120);
}

function closeEditPostModal() {
    const modal = document.getElementById("editPostModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("edit-post-modal-open");
    editingPostId = null;
}

function updateEditPostCounter() {
    const input = document.getElementById("editPostInput");
    const counter = document.getElementById("editPostCounter");
    if (input && counter) counter.textContent = input.value.length + " characters";
}

document.addEventListener("input", event => {
    if (event.target && event.target.id === "editPostInput") updateEditPostCounter();
});

async function saveEditedPost() {
    const input = document.getElementById("editPostInput");
    const button = document.getElementById("saveEditedPostBtn");
    const text = input ? input.value.trim() : "";
    if (!editingPostId || !text || button.disabled) return;

    button.disabled = true;
    button.textContent = "Saving...";
    try {
        const res = await fetch("/api/posts/edit", {
            method: "PUT",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ postId: editingPostId, text })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Update failed.");

        closeEditPostModal();
        await loadPosts();
    } catch (err) {
        console.error("EDIT POST ERROR:", err);
        alert(err.message || "Could not update post.");
    } finally {
        button.disabled = false;
        button.textContent = "Save Changes";
    }
}

// =====================================================
// CREATE POST
// =====================================================

let isCreatingPost = false;

async function createPost() {

    // Prevent duplicate post submissions from rapid repeated taps.
    if (isCreatingPost) {
        return;
    }

    const text =
        document
            .getElementById("postText")
            .value
            .trim();

    const imageInput =
        document.getElementById("postImage");

    const videoInput =
        document.getElementById("postVideo");

    const image =
        imageInput.files[0];

    const video =
        videoInput.files[0];

    // ==========================================
    // CHECK
    // ==========================================

    if (
        text === "" &&
        !image &&
        !video
    ) {

        return;

    }

    // ==========================================
    // PREVENT BOTH IMAGE + VIDEO
    // ==========================================

    if (image && video) {

        alert(
            "Please select Photo OR Video, not both."
        );

        return;

    }

    // Lock the Post button before sending the request.
    isCreatingPost = true;
    const postButton = document.getElementById("postBtn");
    if (postButton) {
        postButton.disabled = true;
        postButton.dataset.originalText = postButton.innerHTML;
        postButton.innerHTML = "Posting...";
        postButton.style.opacity = "0.65";
        postButton.style.cursor = "not-allowed";
    }

    const formData =
        new FormData();

    formData.append(
        "userId",
        user._id
    );

    formData.append(
        "username",
        user.username
    );

    formData.append(
        "avatar",
        user.avatar || ""
    );

    formData.append(
        "text",
        text
    );

    // ==========================================
    // FILE
    // ==========================================

    if (image) {

        formData.append(
            "file",
            image
        );

    }

    if (video) {

        formData.append(
            "file",
            video
        );

    }

    try {

        const res = await fetch(
    "/api/posts/create",
    {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData
    }
);

        const data =
            await res.json();

        if (data.success) {

            // Clear text
            document.getElementById(
                "postText"
            ).value = "";

            // Clear image
            imageInput.value = "";

            // Clear video
            videoInput.value = "";

            // Hide preview
            const preview =
                document.getElementById(
                    "postPreview"
                );

            if (preview) {
                preview.style.display =
                    "none";
            }

            // Reload posts and refresh the DATA reward notification.
            loadPosts();
            updateHomeDataRewardBadge();

        } else {

            alert(
                data.message ||
                "Failed to create post"
            );

        }

    } catch (err) {

        console.error(
            "CREATE POST ERROR:",
            err
        );

        alert(
            "❌ Failed to create post"
        );

    } finally {

        isCreatingPost = false;

        if (postButton) {
            postButton.disabled = false;
            postButton.innerHTML =
                postButton.dataset.originalText || "➤ Post";
            postButton.style.opacity = "";
            postButton.style.cursor = "";
        }

    }

}


// =====================================================
// LIKE POST
// =====================================================

async function likePost(postId){

    try{

        const res =
            await fetch(
                "/api/posts/like",
                {
                    method:"PUT",

                    headers: getAuthHeaders({
                 "Content-Type": "application/json"
                }),

                    body:JSON.stringify({
                        postId,
                        username:
                            user.username
                    })
                }
            );


        const data =
            await res.json();


        if(data.success){

            loadPosts();

        }else{

            alert(
                data.message ||
                "Like failed."
            );

        }

    }catch(err){

        console.error(
            "LIKE ERROR:",
            err
        );

    }

}


// =====================================================
// DELETE POST
// =====================================================

async function deletePost(postId){

    const confirmDelete =
        confirm(
            "Delete this post?"
        );


    if(!confirmDelete){

        return;

    }


    try{

        const res =
            await fetch(
                "/api/posts/delete",
                {
                    method:"DELETE",

                    headers: getAuthHeaders({
                  "Content-Type": "application/json"
                 }),

                    body:JSON.stringify({
                        postId
                    })
                }
            );


        const data =
            await res.json();


        if(data.success){

            alert(
                "🗑️ Post Deleted"
            );

            loadPosts();

        }else{

            alert(
                data.message ||
                "Delete failed."
            );

        }

    }catch(err){

        console.error(
            "DELETE ERROR:",
            err
        );

    }

}


// =====================================================
// NOTIFICATION COUNT
// =====================================================

async function loadNotificationCount(){

    try{

        const res = await fetch(
    "/api/notifications/count/" +
    encodeURIComponent(user.username),
    {
        headers: getAuthHeaders()
    }
);

        const data =
            await res.json();


        const badge =
            document.getElementById(
                "notificationCount"
            );


        const menuBadge =
            document.getElementById(
                "menuNotificationCount"
            );


        if(!data.success){

            return;

        }


        if(data.count > 0){

            if(badge){

                badge.innerText =
                    data.count;

                badge.style.display =
                    "flex";

            }


            if(menuBadge){

                menuBadge.innerText =
                    data.count;

                menuBadge.style.display =
                    "inline-block";

            }

        }else{

            if(badge){

                badge.innerText = "";

                badge.style.display =
                    "none";

            }


            if(menuBadge){

                menuBadge.innerText = "";

                menuBadge.style.display =
                    "none";

            }

        }

    }catch(err){

        console.error(
            "NOTIFICATION ERROR:",
            err
        );

    }

}


loadNotificationCount();


setInterval(
    loadNotificationCount,
    5000
);


function formatPostText(text) {

    let cleanText = String(text || "");

    // =====================================
    // 1. DECODE HTML ENTITIES
    // =====================================

    const decoder = document.createElement("textarea");

    for (let i = 0; i < 5; i++) {

        decoder.innerHTML = cleanText;

        const decoded = decoder.value;

        if (decoded === cleanText) break;

        cleanText = decoded;
    }

    // =====================================
    // 2. REMOVE COMPLETE ANCHOR TAGS
    // =====================================

    const parser = new DOMParser();

    if (/<a\b|<\/a>/i.test(cleanText)) {

        const doc = parser.parseFromString(
            cleanText,
            "text/html"
        );

        cleanText = doc.body.textContent || "";

    }

    // =====================================
    // 3. REMOVE LEFTOVER ANCHOR ATTRIBUTES
    // =====================================

    cleanText = cleanText
        .replace(
            /\b(?:href|target|rel|class)\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi,
            ""
        )
        .replace(/<\/?a\b[^>]*>/gi, "")
        .replace(/^\s*>+|>+\s*$/g, "")
        .replace(/[ \t]{2,}/g, " ");

    // =====================================
    // 4. ESCAPE HTML SAFELY
    // =====================================

    function escapeHTML(value) {

        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    }

    // =====================================
    // 5. CREATE CLICKABLE URLS
    // =====================================

    const urlPattern =
        /https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi;

    let result = "";
    let lastIndex = 0;
    let match;

    while ((match = urlPattern.exec(cleanText)) !== null) {

        const originalURL = match[0];

        let cleanURL = originalURL;
        let ending = "";

        while (/[.,!?;:)\]}]$/.test(cleanURL)) {

            ending = cleanURL.slice(-1) + ending;

            cleanURL = cleanURL.slice(0, -1);
        }

        result += escapeHTML(
            cleanText.slice(lastIndex, match.index)
        );

        const href = cleanURL.startsWith("www.")
            ? "https://" + cleanURL
            : cleanURL;

        try {

            const parsed = new URL(href);

            if (
                parsed.protocol === "https:" ||
                parsed.protocol === "http:"
            ) {

                result +=
                    `<a href="${escapeHTML(parsed.href)}" target="_blank" rel="noopener noreferrer" class="post-link">${escapeHTML(cleanURL)}</a>` +
                    escapeHTML(ending);

            } else {

                result += escapeHTML(originalURL);

            }

        } catch (error) {

            result += escapeHTML(originalURL);

        }

        lastIndex = match.index + originalURL.length;
    }

    result += escapeHTML(
        cleanText.slice(lastIndex)
    );

    return result.replace(/\r\n|\r|\n/g, "<br>");
}


// =====================================================
// HOME FEED FOLLOW / UNFOLLOW
// Uses the existing authenticated /api/users/follow endpoint.
// =====================================================
function isHomeFollowing(username) {
    const following = Array.isArray(user && user.following) ? user.following : [];
    return following.some(name =>
        String(name).toLowerCase() === String(username || "").toLowerCase()
    );
}

function paintHomeFollowButton(button, following) {
    if (!button) return;
    button.classList.toggle("is-following", following);
    button.innerHTML = following
        ? '<i class="fa-solid fa-user-check" aria-hidden="true"></i><span>Following</span>'
        : '<i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Follow</span>';
    button.setAttribute("aria-pressed", following ? "true" : "false");
    button.setAttribute("aria-label", following ? "Unfollow this user" : "Follow this user");
}

async function toggleHomeFollow(targetUsername, button) {
    const target = String(targetUsername || "").trim();
    if (!target || !user || target.toLowerCase() === String(user.username || "").toLowerCase()) return;
    if (!button || button.disabled) return;

    const wasFollowing = isHomeFollowing(target);
    button.disabled = true;
    button.classList.add("is-loading");

    try {
        const response = await fetch("/api/users/follow", {
            method: "PUT",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ targetUsername: target })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || "Could not update follow status.");
        }

        const following = Array.isArray(user.following) ? [...user.following] : [];
        const next = result.action === "follow"
            ? [...following.filter(name => String(name).toLowerCase() !== target.toLowerCase()), target]
            : following.filter(name => String(name).toLowerCase() !== target.toLowerCase());
        user.following = next;
        localStorage.setItem("user", JSON.stringify(user));
        paintHomeFollowButton(button, result.action === "follow");
    } catch (error) {
        console.error("HOME FOLLOW ERROR:", error);
        alert(error.message || "Could not update follow status.");
        paintHomeFollowButton(button, wasFollowing);
    } finally {
        button.disabled = false;
        button.classList.remove("is-loading");
    }
}


// =====================================================
// HOME PAGE DISCOVERY + PAGE POST ACTIONS
// =====================================================
async function loadHomeRecommendedPages() {
    const section = document.getElementById("homeRecommendedPages");
    const list = document.getElementById("homeRecommendedList");
    if (!section || !list) return;
    try {
        const response = await fetch("/api/pages/discover?limit=5", { headers: getAuthHeaders() });
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.pages) || !data.pages.length) {
            section.hidden = true;
            return;
        }
        list.replaceChildren();
        data.pages.slice(0, 5).forEach(page => {
            const card = document.createElement("article");
            card.className = "home-recommended-card";
            const link = document.createElement("a");
            link.href = "/pages/view.html?username=" + encodeURIComponent(page.username);
            const avatar = document.createElement("img");
            avatar.src = page.avatar || "/images/default.png";
            avatar.alt = "";
            avatar.loading = "lazy";
            const nameRow = document.createElement("span");
            nameRow.className = "home-recommended-name-row";
            const name = document.createElement("strong");
            name.textContent = page.name || "2Chat Page";
            nameRow.append(name);
            if (page.pageVerified === true) {
                const badge = document.createElement("span");
                badge.className = "home-page-verified-badge";
                badge.textContent = "✓";
                badge.setAttribute("role", "img");
                badge.setAttribute("aria-label", "Verified Page");
                badge.title = "Verified Page";
                nameRow.append(badge);
            }
            const handle = document.createElement("small");
            handle.textContent = "@" + (page.username || "");
            link.append(avatar, nameRow, handle);
            const follow = document.createElement("button");
            follow.type = "button";
            follow.className = "home-follow-btn" + (page.isFollowing ? " is-following" : "");
            follow.textContent = page.isFollowing ? "Following" : "Follow";
            follow.addEventListener("click", async () => {
                if (!localStorage.getItem("token")) { location.href = "/login.html"; return; }
                follow.disabled = true;
                try {
                    const response = await fetch("/api/pages/" + encodeURIComponent(page.id) + "/follow", {
                        method: page.isFollowing ? "DELETE" : "POST",
                        headers: getAuthHeaders()
                    });
                    const result = await response.json();
                    if (!response.ok || !result.success) throw new Error(result.message || "Could not update Page follow.");
                    page.isFollowing = !page.isFollowing;
                    follow.textContent = page.isFollowing ? "Following" : "Follow";
                    follow.classList.toggle("is-following", page.isFollowing);
                } catch (error) { alert(error.message); }
                finally { follow.disabled = false; }
            });
            card.append(link, follow);
            list.append(card);
        });
        section.hidden = false;
    } catch (error) {
        console.warn("HOME RECOMMENDED PAGES ERROR:", error);
        section.hidden = true;
    }
}

async function toggleHomePageFollow(button) {
    const pageId = button?.dataset.pageId;
    if (!pageId) return;
    if (!localStorage.getItem("token")) { location.href = "/login.html"; return; }
    const wasFollowing = button.dataset.following === "true";
    button.disabled = true;
    try {
        const response = await fetch("/api/pages/" + encodeURIComponent(pageId) + "/follow", {
            method: wasFollowing ? "DELETE" : "POST",
            headers: getAuthHeaders()
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not update Page follow.");
        button.dataset.following = wasFollowing ? "false" : "true";
        button.classList.toggle("is-following", !wasFollowing);
        button.innerHTML = !wasFollowing
            ? '<i class="fa-solid fa-check" aria-hidden="true"></i><span>Following</span>'
            : '<i class="fa-solid fa-plus" aria-hidden="true"></i><span>Follow</span>';
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; }
}

async function toggleHomePageLike(postId, button) {
    if (!localStorage.getItem("token")) { location.href = "/login.html"; return; }
    button.disabled = true;
    try {
        const response = await fetch("/api/page-social/posts/" + encodeURIComponent(postId) + "/like", {
            method: "POST", headers: getAuthHeaders()
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not update Like.");
        button.dataset.liked = data.liked ? "true" : "false";
        button.innerHTML = '<i class="fa-' + (data.liked ? "solid" : "regular") + ' fa-heart"></i><span>' + (data.liked ? "Liked" : "Like") + '</span>';
        const card = button.closest(".home-page-post");
        const count = card?.querySelector("[data-page-likes]");
        if (count) count.textContent = String(data.likesCount);
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; }
}

async function toggleHomePageComments(postId, button) {
    const panel = document.getElementById("home-page-comments-" + postId);
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (panel.hidden || panel.dataset.loaded === "true") return;
    const list = panel.querySelector(".home-page-comments-list");
    try {
        const response = await fetch("/api/page-social/posts/" + encodeURIComponent(postId) + "/comments");
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not load comments.");
        list.replaceChildren();
        (data.comments || []).forEach(comment => {
            const item = document.createElement("p");
            const author = document.createElement("strong");
            author.textContent = comment.username + ": ";
            item.append(author, document.createTextNode(comment.text || ""));
            list.append(item);
        });
        if (!data.comments?.length) {
            const empty = document.createElement("small");
            empty.textContent = "No comments yet.";
            list.append(empty);
        }
        panel.dataset.loaded = "true";
    } catch (error) {
        const message = document.createElement("small");
        message.textContent = error.message;
        list.append(message);
    }
}

async function submitHomePageComment(postId, button) {
    const input = button?.parentElement?.querySelector("input");
    const text = input?.value.trim();
    if (!text) return;
    if (!localStorage.getItem("token")) { location.href = "/login.html"; return; }
    button.disabled = true;
    try {
        const response = await fetch("/api/page-social/posts/" + encodeURIComponent(postId) + "/comments", {
            method: "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ text })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not add comment.");
        input.value = "";
        const panel = document.getElementById("home-page-comments-" + postId);
        if (panel) {
            panel.dataset.loaded = "false";
            panel.hidden = false;
            const list = panel.querySelector(".home-page-comments-list");
            if (list) {
                const refreshed = await fetch("/api/page-social/posts/" + encodeURIComponent(postId) + "/comments");
                const commentsData = await refreshed.json();
                if (refreshed.ok && commentsData.success) {
                    list.replaceChildren();
                    (commentsData.comments || []).forEach(comment => {
                        const item = document.createElement("p");
                        const author = document.createElement("strong");
                        author.textContent = comment.username + ": ";
                        item.append(author, document.createTextNode(comment.text || ""));
                        list.append(item);
                    });
                    panel.dataset.loaded = "true";
                }
            }
        }
        const count = button.closest(".home-page-post")?.querySelector("[data-page-comments]");
        if (count) count.textContent = String(Number(count.textContent || 0) + 1);
    } catch (error) { alert(error.message); }
    finally { button.disabled = false; }
}

async function shareHomePagePost(postId) {
    try {
        const response = await fetch("/api/page-social/posts/" + encodeURIComponent(postId) + "/share", { method: "POST" });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not share Page post.");
        const url = new URL(data.shareUrl, location.origin).href;
        if (navigator.share) await navigator.share({ title: "2Chat Page post", url });
        else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); alert("Post link copied."); }
        else alert(url);
    } catch (error) { if (error.name !== "AbortError") alert(error.message); }
}

loadHomeRecommendedPages();

// =====================================================
// LOAD POSTS
// =====================================================

var homePostsLoading = false;
var homePostsReloadQueued = false;
var lastHomePostsRefresh = 0;

async function loadPosts() {

    const feed = document.getElementById("feed");

    if (!feed) return;

    if (homePostsLoading) {
        homePostsReloadQueued = true;
        return;
    }

    homePostsLoading = true;

    try {

        const res = await fetch("/api/posts", { headers: getAuthHeaders() });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Could not load personal posts.");

        // Load public Page posts independently so a temporary Page-feed failure
        // never hides the existing personal feed.
        let pagePosts = [];
        try {
            const pageResponse = await fetch("/api/page-social/feed?page=1&limit=30", {
                headers: getAuthHeaders()
            });
            const pageData = await pageResponse.json();
            if (pageResponse.ok && pageData.success && Array.isArray(pageData.posts)) {
                pagePosts = pageData.posts.map(item => ({
                    _id: item.id,
                    isPagePost: true,
                    pageId: item.pageId,
                    page: item.page,
                    username: item.page?.username || "Page",
                    avatar: item.page?.avatar || "",
                    text: item.text || "",
                    image: item.mediaType === "image" ? item.mediaUrl : "",
                    video: item.mediaType === "video" ? item.mediaUrl : "",
                    likes: [],
                    likesCount: Number(item.likesCount || 0),
                    likedByMe: item.likedByMe === true,
                    comments: [],
                    commentCount: Number(item.commentCount || 0),
                    shareCount: Number(item.shareCount || 0),
                    createdAt: item.createdAt
                }));
            }
        } catch (pageFeedError) {
            console.warn("HOME PAGE POSTS LOAD ERROR:", pageFeedError);
        }

        data.posts = [...(Array.isArray(data.posts) ? data.posts : []), ...pagePosts]
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        if (!data.posts.length) {

            feed.innerHTML = `
                <div class="loading">
                    No posts found.
                </div>
            `;

            return;
        }

        // Load approved Shorts for Facebook-style in-feed Reels shelves.
        // This request is optional: Home posts must still render if Shorts are unavailable.
        let homeReels = [];
        try {
            const token = localStorage.getItem("token");
            const reelsResponse = await fetch("/api/shorts/foryou", {
                headers: token ? { "Authorization": "Bearer " + token } : {}
            });
            const reelsData = await reelsResponse.json();
            if (reelsResponse.ok && reelsData.success && Array.isArray(reelsData.videos)) {
                homeReels = reelsData.videos
                    .filter(item => item && item.moderationStatus === "approved" && item.video)
                    .slice(0, 24);
            }
        } catch (reelsError) {
            console.warn("HOME IN-FEED REELS LOAD ERROR:", reelsError);
        }

        // Load Pages for in-feed discovery shelves. This is optional and must
        // never prevent personal or Page posts from rendering.
        let homeDiscoveryPages = [];
        try {
            const pagesResponse = await fetch("/api/pages/discover?limit=12", {
                headers: getAuthHeaders()
            });
            const pagesData = await pagesResponse.json();
            if (pagesResponse.ok && pagesData.success && Array.isArray(pagesData.pages)) {
                homeDiscoveryPages = pagesData.pages.filter(page => page && page.id && page.username).slice(0, 12);
            }
        } catch (pagesError) {
            console.warn("HOME IN-FEED PAGE DISCOVERY ERROR:", pagesError);
        }

        // Safely escape user-generated text
        const escapeHTML = (value) => {

            return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]);

        };

        let html = "";

        data.posts.forEach(post => {

            if (post.isPagePost) {
                const pageName = escapeHTML(post.page?.name || "2Chat Page");
                const pageUsername = escapeHTML(post.page?.username || "");
                const pageAvatar = escapeHTML(post.page?.avatar || "/images/default.png");
                const pageVerified = post.page?.verifiedBadgeActive === true;
                const pageVerifiedMark = pageVerified
                    ? '<i class="fa-solid fa-circle-check verified-inline-mark" title="Verified Page" aria-label="Verified Page"></i>'
                    : "";
                const pageId = escapeHTML(post.pageId || "");
                const pagePostId = escapeHTML(post._id || "");
                const pageDate = post.createdAt ? new Date(post.createdAt).toLocaleString() : "";
                const pageMedia = post.image
                    ? '<div class="post-image"><img src="' + escapeHTML(post.image) + '" alt="Page post image" loading="lazy"></div>'
                    : post.video
                        ? '<div class="post-video"><video src="' + escapeHTML(post.video) + '" controls playsinline preload="metadata"></video></div>'
                        : "";
                const isFollowingPage = post.page?.isFollowing === true;
                html += `
                    <article class="post-card home-page-post" data-page-post-id="${pagePostId}">
                        <div class="post-header">
                            <div class="post-user">
                                <span class="post-avatar-wrap">
                                    <img class="post-avatar" src="${pageAvatar}" alt="" loading="lazy">
                                </span>
                                <div>
                                    <h4><a href="/pages/view.html?username=${encodeURIComponent(pageUsername)}" class="home-page-name-link">${pageName} ${pageVerifiedMark}</a></h4>
                                    <small>Page · ${pageDate}</small>
                                </div>
                            </div>
                            <button type="button" class="home-follow-btn ${isFollowingPage ? "is-following" : ""}"
                                data-page-id="${pageId}" data-following="${isFollowingPage ? "true" : "false"}"
                                onclick="toggleHomePageFollow(this)">
                                <i class="fa-solid ${isFollowingPage ? "fa-check" : "fa-plus"}" aria-hidden="true"></i>
                                <span>${isFollowingPage ? "Following" : "Follow"}</span>
                            </button>
                        </div>
                        ${post.text ? '<div class="post-text">' + formatPostText(post.text) + '</div>' : ""}
                        ${pageMedia}
                        <div class="post-stats">
                            <span>❤️ <span data-page-likes>${Number(post.likesCount || 0)}</span></span>
                            <span>💬 <span data-page-comments>${Number(post.commentCount || 0)}</span></span>
                        </div>
                        <div class="post-actions">
                            <button type="button" onclick="toggleHomePageLike('${pagePostId}', this)" data-liked="${post.likedByMe ? "true" : "false"}">
                                <i class="fa-${post.likedByMe ? "solid" : "regular"} fa-heart"></i><span>${post.likedByMe ? "Liked" : "Like"}</span>
                            </button>
                            <button type="button" onclick="toggleHomePageComments('${pagePostId}', this)">
                                <i class="fa-regular fa-comment"></i><span>Comment</span>
                            </button>
                            <button type="button" onclick="shareHomePagePost('${pagePostId}')">
                                <i class="fa-solid fa-share"></i><span>Share</span>
                            </button>
                        </div>
                        <div class="home-page-comments" id="home-page-comments-${pagePostId}" hidden>
                            <div class="home-page-comments-list"></div>
                            <div class="comment-box" style="display:flex">
                                <input type="text" maxlength="2000" placeholder="Write a comment..." aria-label="Write a Page comment">
                                <button type="button" onclick="submitHomePageComment('${pagePostId}', this)"><i class="fa-solid fa-paper-plane"></i></button>
                            </div>
                        </div>
                    </article>
                `;
                return;
            }


            const liked =
                Array.isArray(post.likes) &&
                post.likes.includes(user.username);

            const comments = Array.isArray(post.comments)
                ? post.comments
                : [];

            const likes = Array.isArray(post.likes)
                ? post.likes
                : [];

            const safeText = String(post.text || "")
                .replace(/`/g, "\\`");

            const username = escapeHTML(post.username || "User");

            const postDate = post.createdAt
                ? new Date(post.createdAt).toLocaleString()
                : "";

            const avatar = escapeHTML(
                post.avatar || "/images/default.png"
            );
            const isVerified = post.verifiedBadgeActive === true;
            const isOwnPost = String(post.username || "").toLowerCase() === String(user.username || "").toLowerCase();
            const isFollowingPostAuthor = isHomeFollowing(post.username);
            const verifiedMark = isVerified
                ? '<i class="fa-solid fa-circle-check verified-inline-mark" title="Verified account" aria-label="Verified account"></i>'
                : "";
            const verifiedAvatarMark = isVerified
                ? '<span class="verified-avatar-mark" title="Verified account" aria-label="Verified account"><i class="fa-solid fa-check"></i></span>'
                : "";
            const followButtonHTML = !isOwnPost
                ? '<button type="button" class="home-follow-btn' + (isFollowingPostAuthor ? ' is-following' : '') + '" data-target-username="' + escapeHTML(post.username || "") + '" aria-pressed="' + (isFollowingPostAuthor ? 'true' : 'false') + '" aria-label="' + (isFollowingPostAuthor ? 'Unfollow this user' : 'Follow this user') + '" onclick="toggleHomeFollow(this.dataset.targetUsername, this)">' + (isFollowingPostAuthor ? '<i class="fa-solid fa-user-check" aria-hidden="true"></i><span>Following</span>' : '<i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Follow</span>') + '</button>'
                : "";

            const postId = escapeHTML(post._id);

            const imageURL = post.image
                ? escapeHTML(post.image)
                : "";

            const videoURL = post.video
                ? escapeHTML(post.video)
                : "";

            // =====================================
            // COMMENTS HTML
            // =====================================

            const commentsHTML = comments.length

                ? comments.map(comment => {

                    const commentId = escapeHTML(comment._id || "");
                    const replies = Array.isArray(comment.replies)
                        ? comment.replies
                        : [];

                    const repliesHTML = replies.map(reply => `
                        <div style="display:flex;align-items:flex-start;gap:8px;margin:8px 0 0 28px;padding:8px 10px;background:rgba(127,127,127,0.08);border-radius:10px;">
                            <span class="reply-avatar-wrap">
                                <img class="comment-avatar" src="${escapeHTML(reply.avatar || "/images/default.png")}" alt="Avatar">
                                ${reply.verifiedBadgeActive === true ? '<span class="verified-avatar-mark" title="Verified account" aria-label="Verified account"><i class="fa-solid fa-check"></i></span>' : ""}
                            </span>
                            <div style="min-width:0;">
                                <b>${escapeHTML(reply.username || "User")}${reply.verifiedBadgeActive === true ? ' <i class="fa-solid fa-circle-check verified-inline-mark" aria-label="Verified account"></i>' : ""}</b>
                                <p style="margin:3px 0 0;">${formatPostText(reply.text || "")}</p>
                            </div>
                        </div>
                    `).join("");

                    return `

                        <div class="comment-item" style="margin-bottom:12px;">

                            <span class="comment-avatar-wrap">
                                <img
                                    class="comment-avatar"
                                    src="${escapeHTML(comment.avatar || "/images/default.png")}"
                                    alt="Avatar">
                                ${comment.verifiedBadgeActive === true ? '<span class="verified-avatar-mark" title="Verified account" aria-label="Verified account"><i class="fa-solid fa-check"></i></span>' : ""}
                            </span>

                            <div class="comment-body">

                                <b>
                                    ${escapeHTML(comment.username || "User")}${comment.verifiedBadgeActive === true ? ' <i class="fa-solid fa-circle-check verified-inline-mark" aria-label="Verified account"></i>' : ""}
                                </b>

                                <p>
                                    ${formatPostText(comment.text || "")}
                                </p>

                                <button
                                    type="button"
                                    onclick="toggleReplyForm('${postId}','${commentId}')"
                                    style="margin-top:5px;border:0;background:none;color:#1877f2;cursor:pointer;padding:4px 0;">
                                    Reply
                                </button>

                                <div
                                    id="replyForm-${postId}-${commentId}"
                                    class="reply-form"
                                    style="display:none;gap:6px;margin-top:7px;">

                                    <input
                                        id="replyInput-${postId}-${commentId}"
                                        type="text"
                                        maxlength="1000"
                                        placeholder="Write a reply..."
                                        style="flex:1;min-width:0;padding:8px 10px;border:1px solid #ccc;border-radius:18px;">

                                    <button
                                        type="button"
                                        onclick="replyToComment('${postId}','${commentId}')"
                                        style="border:0;border-radius:18px;padding:7px 12px;background:#1877f2;color:white;cursor:pointer;">
                                        Send
                                    </button>

                                </div>

                                <div class="comment-replies">
                                    ${repliesHTML}
                                </div>

                            </div>

                        </div>

                    `;

                }).join("")

                : `
                    <small class="no-comment">
                        No comments yet
                    </small>
                `;


            // =====================================
            // POST HTML
            // =====================================

            html += `

                <article class="post-card">

                    <!-- POST HEADER -->

                    <div class="post-header">

                        <div class="post-user">

                            <span class="post-avatar-wrap">
                                <img
                                    class="post-avatar"
                                    src="${avatar}"
                                    alt="Profile"
                                    onclick="openProfile('${escapeHTML(post.username)}')">
                                ${verifiedAvatarMark}
                            </span>

                            <div>

                                <h4
                                    onclick="openProfile('${escapeHTML(post.username)}')">

                                    ${username} ${verifiedMark}

                                </h4>

                                <small>
                                    ${escapeHTML(postDate)}
                                </small>

                            </div>

                        </div>

                        ${followButtonHTML}

                        ${
                            post.username === user.username
                            ?

                            `

                                <div class="post-menu">

                                    <button
                                        onclick="editPost(
                                            '${postId}',
                                            \`${safeText}\`
                                        )">

                                        <i class="fa-solid fa-pen"></i>

                                    </button>

                                    <button
                                        onclick="deletePost('${postId}')">

                                        <i class="fa-solid fa-trash"></i>

                                    </button>

                                </div>

                            `

                            : ""

                        }

                    </div>


                    <!-- POST TEXT -->

                    ${
                        post.text
                        ?
                        `
                            <div class="post-text">
                                ${formatPostText(post.text)}
                            </div>
                        `
                        : ""
                    }


                    <!-- POST IMAGE -->

                    ${
                        imageURL
                        ?
                        `

                            <div class="post-image">

                                <img
                                    src="${imageURL}"
                                    alt="Post image"
                                    onclick="openPostImage(this.dataset.imageUrl)" data-image-url="${escapeHTML(imageURL)}">

                            </div>

                        `
                        : ""
                    }


                    <!-- POST VIDEO -->

                    ${
                        videoURL
                        ?
                        `

                            <div class="post-video">

                                <video
                                    src="${videoURL}"
                                    controls
                                    playsinline
                                    preload="metadata">

                                    Your browser does not support video.

                                </video>

                            </div>

                        `
                        : ""
                    }


                    <!-- POST STATS -->

                    <div class="post-stats">

                        <span>

                            ❤️ ${likes.length}

                        </span>


                        <span
                            class="comment-count"
                            role="button"
                            tabindex="0"
                            onclick="toggleComments('${postId}')"
                            onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleComments('${postId}')}">

                            💬 ${comments.length}

                        </span>

                    </div>


                    <!-- POST ACTIONS -->

                    <div class="post-actions">

                        <button
                            onclick="likePost('${postId}')">

                            <i class="${
                                liked
                                ? "fa-solid"
                                : "fa-regular"
                            } fa-heart"></i>

                            <span>Like</span>

                        </button>


                        <button
                            onclick="toggleComment('${postId}')">

                            <i class="fa-regular fa-comment"></i>

                            <span>Comment</span>

                        </button>


                        <button
                            onclick="sharePost('${postId}')">

                            <i class="fa-solid fa-share"></i>

                            <span>Share</span>

                        </button>

                    </div>


                    <!-- COMMENT INPUT -->

                    <div
                        class="comment-box"
                        id="commentBox-${postId}">

                        <input
                            id="comment-${postId}"
                            type="text"
                            placeholder="Write comment...">

                        <button
                            onclick="commentPost('${postId}')">

                            <i class="fa-solid fa-paper-plane"></i>

                        </button>

                    </div>


                    <!-- COMMENTS LIST: HIDDEN BY DEFAULT -->

                    <div
                        class="comments-list"
                        id="commentsList-${postId}"
                        style="display:none;">

                        ${commentsHTML}

                    </div>

                </article>

            `;

        });

        const openCommentBoxes = Array.from(
            feed.querySelectorAll(".comment-box")
        ).filter(item => item.style.display === "flex").map(item => item.id);

        const openCommentLists = Array.from(
            feed.querySelectorAll(".comments-list")
        ).filter(item => item.style.display === "block").map(item => item.id);

        const openReplyForms = Array.from(
            feed.querySelectorAll(".reply-form")
        ).filter(item => item.style.display === "flex").map(item => item.id);

        feed.innerHTML = html;

        // Insert swipeable Page discovery shelves throughout the Home feed.
        // Keep them separate from Reels and preserve normal vertical page scrolling.
        if (homeDiscoveryPages.length) {
            const feedPosts = Array.from(feed.querySelectorAll(":scope > .post-card, :scope > .home-page-post"));
            [9, 19, 29].forEach((position, shelfIndex) => {
                if (feedPosts.length <= position) return;
                const batch = homeDiscoveryPages.slice(shelfIndex * 4, shelfIndex * 4 + 6);
                if (!batch.length) return;

                const shelf = document.createElement("section");
                shelf.className = "home-pages-shelf";
                shelf.setAttribute("aria-label", "Recommended Pages");
                const heading = document.createElement("div");
                heading.className = "home-pages-shelf-heading";
                heading.innerHTML = '<div><strong><i class="fa-solid fa-flag" aria-hidden="true"></i> Pages to Follow</strong><span>Swipe to discover Pages</span></div><a href="/pages/discover.html">Explore all</a>';
                const rail = document.createElement("div");
                rail.className = "home-pages-shelf-rail";
                rail.setAttribute("role", "region");
                rail.setAttribute("aria-label", "Swipeable recommended Pages");

                batch.forEach(page => {
                    const card = document.createElement("article");
                    card.className = "home-page-shelf-card";
                    const link = document.createElement("a");
                    link.className = "home-page-shelf-link";
                    link.href = "/pages/view.html?username=" + encodeURIComponent(page.username);
                    const avatar = document.createElement("img");
                    avatar.src = page.avatar || "/images/default.png";
                    avatar.alt = "";
                    avatar.loading = "lazy";
                    const nameRow = document.createElement("span");
                    nameRow.className = "home-page-shelf-name";
                    const name = document.createElement("strong");
                    name.textContent = page.name || "2Chat Page";
                    nameRow.append(name);
                    if (page.pageVerified === true) {
                        const badge = document.createElement("span");
                        badge.className = "home-page-verified-badge";
                        badge.textContent = "✓";
                        badge.title = "Verified Page";
                        badge.setAttribute("aria-label", "Verified Page");
                        nameRow.append(badge);
                    }
                    const handle = document.createElement("small");
                    handle.textContent = "@" + page.username;
                    link.append(avatar, nameRow, handle);

                    const follow = document.createElement("button");
                    follow.type = "button";
                    follow.className = "home-follow-btn home-page-shelf-follow" + (page.isFollowing ? " is-following" : "");
                    follow.dataset.pageId = page.id;
                    follow.dataset.following = page.isFollowing ? "true" : "false";
                    follow.innerHTML = page.isFollowing
                        ? '<i class="fa-solid fa-check" aria-hidden="true"></i><span>Following</span>'
                        : '<i class="fa-solid fa-plus" aria-hidden="true"></i><span>Follow</span>';
                    follow.addEventListener("click", () => toggleHomePageFollow(follow));
                    card.append(link, follow);
                    rail.append(card);
                });

                shelf.append(heading, rail);
                feedPosts[position].after(shelf);
            });
        }

        // Insert a horizontal, swipeable Reels shelf after every six feed posts.
        // Native page scrolling remains vertical; each shelf scrolls horizontally.
        if (homeReels.length) {
            const postCards = Array.from(feed.querySelectorAll(":scope > .post-card"));
            const shelfPositions = [5, 11, 17, 23];
            shelfPositions.forEach((position, shelfIndex) => {
                if (postCards.length <= position) return;
                const batch = homeReels.slice(shelfIndex * 4, shelfIndex * 4 + 6);
                if (!batch.length) return;

                const shelf = document.createElement("section");
                shelf.className = "home-reels-shelf";
                shelf.setAttribute("aria-label", "Reels");
                const heading = document.createElement("div");
                heading.className = "home-reels-heading";
                heading.innerHTML = '<div><strong><i class="fa-solid fa-clapperboard" aria-hidden="true"></i> Reels</strong><span>Swipe to see more</span></div><a href="/shorts.html">See all</a>';
                const rail = document.createElement("div");
                rail.className = "home-reels-rail";
                rail.setAttribute("role", "region");
                rail.setAttribute("aria-label", "Swipeable Reels");
                batch.forEach(short => {
                    const card = document.createElement("article");
                    card.className = "home-reel-card";
                    const video = document.createElement("video");
                    video.className = "home-reel-video";
                    // Defer Cloudinary delivery until this Reel approaches the viewport.
                    // Metadata preloads across every card can consume bandwidth before playback.
                    video.dataset.src = short.video;
                    video.muted = true;
                    video.loop = true;
                    video.playsInline = true;
                    video.preload = "none";
                    video.setAttribute("aria-label", "Short video by " + (short.username || "creator"));
                    const overlay = document.createElement("div");
                    overlay.className = "home-reel-overlay";
                    const creator = document.createElement("strong");
                    creator.textContent = "@" + (short.username || "creator");
                    const caption = document.createElement("span");
                    caption.textContent = short.caption || "Watch this Short";
                    overlay.append(creator, caption);
                    const open = document.createElement("a");
                    open.className = "home-reel-open";
                    open.href = "/shorts.html?video=" + encodeURIComponent(String(short._id || ""));
                    open.setAttribute("aria-label", "Open this Short");
                    open.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i>';
                    card.append(video, overlay, open);
                    rail.append(card);
                });
                shelf.append(heading, rail);
                postCards[position].after(shelf);
            });

            // Play only Reel cards currently visible; pause them as they leave view.
            if ("IntersectionObserver" in window) {
                const reelObserver = new IntersectionObserver(entries => {
                    entries.forEach(entry => {
                        const video = entry.target;
                        if (entry.isIntersecting) {
                            // Start fetching only when near the visible area.
                            if (!video.src && video.dataset.src) {
                                video.src = video.dataset.src;
                                video.load();
                            }
                            if (entry.intersectionRatio >= 0.65) {
                                video.play().catch(() => {});
                            } else {
                                video.pause();
                            }
                        } else {
                            video.pause();
                        }
                    });
                }, { rootMargin: "180px 0px", threshold: [0, 0.65, 1] });
                feed.querySelectorAll(".home-reel-video").forEach(video => reelObserver.observe(video));
            }
        }

        openCommentBoxes.forEach(id => {
            const item = document.getElementById(id);
            if (item) item.style.display = "flex";
        });

        openCommentLists.forEach(id => {
            const item = document.getElementById(id);
            if (item) item.style.display = "block";
        });

        openReplyForms.forEach(id => {
            const item = document.getElementById(id);
            if (item) item.style.display = "flex";
        });

    } catch (err) {

        console.error("LOAD POSTS ERROR:", err);

        feed.innerHTML = `

            <div class="loading">

                ❌ Failed to load posts.

            </div>

        `;

    } finally {

        // Record the refresh attempt so the periodic refresh does not
        // repeatedly reload the feed when a request fails.
        lastHomePostsRefresh = Date.now();
        homePostsLoading = false;

        if (homePostsReloadQueued) {
            homePostsReloadQueued = false;
            setTimeout(loadPosts, 150);
        }

    }

}


// Refresh Home after returning to the app and periodically while visible.
window.refreshHomeIfNeeded = function () {

    if (document.visibilityState && document.visibilityState !== "visible") {
        return;
    }

    // Do not replace the feed while the user is typing or watching a post video.
    const activeElement = document.activeElement;
    if (activeElement && (
        activeElement.tagName === "INPUT" ||
        activeElement.tagName === "TEXTAREA"
    )) {
        return;
    }

    const playingVideo = document.querySelector("#feed video:not([paused])");
    if (playingVideo && !playingVideo.paused) {
        return;
    }

    if (!homePostsLoading && Date.now() - lastHomePostsRefresh >= 30000) {
        loadPosts();
    }
};

document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
        window.refreshHomeIfNeeded();
    }
});

setInterval(function () {
    window.refreshHomeIfNeeded();
}, 60000);


loadPosts();
                                                                       
// =====================================================
// IMAGE PREVIEW
// =====================================================

const postImage =
    document.getElementById(
        "postImage"
    );


if(postImage){

    postImage.addEventListener(
        "change",
        () => {

            const file =
                postImage.files[0];


            if(!file){

                return;

            }


            const reader =
                new FileReader();


            reader.onload =
                function(e){

                    const previewImage =
                        document.getElementById(
                            "postPreviewImage"
                        );


                    const preview =
                        document.getElementById(
                            "postPreview"
                        );


                    if(previewImage){

                        previewImage.src =
                            e.target.result;

                    }


                    if(preview){

                        preview.style.display =
                            "block";

                    }

                };


            reader.readAsDataURL(
                file
            );

        }
    );

}


// =====================================================
// REMOVE POST IMAGE
// =====================================================

function removePostImage(){

    const postImage =
        document.getElementById(
            "postImage"
        );


    const preview =
        document.getElementById(
            "postPreview"
        );


    if(postImage){

        postImage.value =
            "";

    }


    if(preview){

        preview.style.display =
            "none";

    }

}


// =====================================================
// OPEN PROFILE
// =====================================================

function openProfile(
    username
){

    location.href =
        "/profile.html?user=" +
        encodeURIComponent(
            username
        );

}


// =====================================================
// VIEW POST
// =====================================================

function viewPost(
    postId
){

    location.href =
        "/post.html?id=" +
        encodeURIComponent(
            postId
        );

}


// =====================================================
// FRIEND REQUEST
// =====================================================

async function sendFriendRequest(){

    if(typeof profileUser ===
        "undefined"){

        return;

    }


    try{

        const res =
            await fetch(
                "/api/friends/send",
                {
                    method:"POST",

                    headers:{
                        "Content-Type":
                            "application/json"
                    },

                    body:JSON.stringify({

                        sender:
                            user.username,

                        receiver:
                            profileUser

                    })
                }
            );


        const data =
            await res.json();


        alert(
            data.message ||
            "Friend request sent."
        );

    }catch(err){

        console.error(
            "FRIEND REQUEST ERROR:",
            err
        );

    }

}


// =====================================================
// STATUS BAR — HOME STORIES
// =====================================================

let isUploadingHomeStatus = false;

async function loadStatusBar() {
    const box = document.getElementById("friendsStatus");
    if (!box || !user) return;

    try {
        const response = await fetch("/api/status/all", {
            headers: getAuthHeaders()
        });
        if (!response.ok) throw new Error("Could not load statuses.");

        const result = await response.json();
        if (!result.success || !Array.isArray(result.statuses)) {
            throw new Error("Invalid status response.");
        }

        const activeStatuses = result.statuses.filter(status =>
            status && status._id && status.username
        );
        window.homeStatuses = activeStatuses;
        box.hidden = false;

        // Show only the newest active status for each account.
        const latestByUser = new Map();
        activeStatuses.forEach(status => {
            const previous = latestByUser.get(status.username);
            if (!previous || new Date(status.createdAt) < new Date(previous.createdAt)) {
                latestByUser.set(status.username, status);
            }
        });

        const ownStatus = latestByUser.get(user.username) || null;
        const otherStatuses = Array.from(latestByUser.values())
            .filter(status => status.username !== user.username)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const safe = value => String(value || "").replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[char]));

        const avatar = safe(user.avatar || "/images/default.png");
        const ownRing = ownStatus ? "has-status" : "no-status";
        const ownVerifiedMark = user.verifiedBadgeActive === true
            ? '<span class="home-status-verified-mark" title="Verified account" aria-label="Verified account"><i class="fa-solid fa-check"></i></span>'
            : "";

        box.innerHTML = `
            <div class="home-status-heading">
                <strong>Status</strong>
                <span>Share a moment that disappears after 24 hours</span>
                <div class="home-status-create-actions"><button type="button" class="home-status-text-button" onclick="createTextStatus()" aria-label="Write status">Aa</button><button type="button" class="home-status-add-button" onclick="chooseHomeStatusFile()" aria-label="Add photo or video status"><i class="fa-solid fa-plus"></i></button></div>
            </div>
            <div class="home-status-list">
                <button type="button" class="home-status-item home-my-status" onclick="pickHomeStatus()">
                    <span class="home-status-avatar ${ownRing}">
                        <img src="${avatar}" alt="Your profile">
                        ${ownVerifiedMark}
                        <span class="home-status-add"><i class="fa-solid fa-plus"></i></span>
                    </span>
                    <span class="home-status-name">My Status</span>
                    <span class="home-status-caption">${ownStatus ? "View or add" : "Add status"}</span>
                </button>
                ${otherStatuses.map(status => `
                    <button type="button" class="home-status-item" onclick="openHomeStatus('${safe(status._id)}')">
                        <span class="home-status-avatar has-status">
                            <img src="${safe(status.avatar || "/images/default.png")}" alt="">
                            ${status.verifiedBadgeActive === true ? '<span class="home-status-verified-mark" title="Verified account" aria-label="Verified account"><i class="fa-solid fa-check"></i></span>' : ""}
                        </span>
                        <span class="home-status-name">${safe(status.username)}${status.verifiedBadgeActive === true ? ' <i class="fa-solid fa-circle-check verified-inline-mark" aria-label="Verified account"></i>' : ""}</span>
                        <span class="home-status-caption">View status</span>
                    </button>
                `).join("")}
            </div>
            <input type="file" id="homeStatusFile" accept="image/*,video/*" hidden>
        `;

        const fileInput = document.getElementById("homeStatusFile");
        if (fileInput) {
            fileInput.addEventListener("change", uploadHomeStatus, { once: true });
        }
    } catch (error) {
        console.error("HOME STATUS ERROR:", error);
        // Avoid showing an empty white placeholder when the endpoint is unavailable.
        box.innerHTML = "";
        box.hidden = true;
    }
}

function createTextStatus() {
    const modal = document.getElementById("textStatusModal");
    const input = document.getElementById("textStatusInput");
    if (!modal || !input) return;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("text-status-modal-open");
    updateTextStatusCounter();
    setTimeout(() => input.focus(), 120);
}

function closeTextStatusModal() {
    const modal = document.getElementById("textStatusModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("text-status-modal-open");
}

function updateTextStatusCounter() {
    const input = document.getElementById("textStatusInput");
    const counter = document.getElementById("textStatusCounter");
    if (input && counter) counter.textContent = input.value.length + "/500";
}

document.addEventListener("input", event => {
    if (event.target && event.target.id === "textStatusInput") updateTextStatusCounter();
});

async function publishTextStatus() {
    const input = document.getElementById("textStatusInput");
    const button = document.getElementById("publishTextStatusBtn");
    const cleanText = input ? input.value.trim() : "";
    if (!cleanText) {
        input && input.focus();
        return;
    }
    if (cleanText.length > 500 || button.disabled) return;

    button.disabled = true;
    button.textContent = "Publishing...";
    try {
        const response = await fetch("/api/status/create", {
            method: "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
                username: user.username,
                avatar: user.avatar || "",
                media: "",
                mediaType: "text",
                text: cleanText
            })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || "Could not publish text status.");
        }
        closeTextStatusModal();
        input.value = "";
        updateTextStatusCounter();
        await loadStatusBar();
    } catch (error) {
        console.error("TEXT STATUS ERROR:", error);
        alert(error.message || "Text status failed.");
    } finally {
        button.disabled = false;
        button.textContent = "Publish Status";
    }
}

function chooseHomeStatusFile() {
    const input = document.getElementById("homeStatusFile");
    if (input) input.click();
}

function pickHomeStatus() {
    const ownStatus = document.querySelector(".home-my-status");
    const statuses = window.homeStatuses || [];
    const latestOwn = statuses.filter(status => status.username === user.username).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))[0];
    if (latestOwn) {
        openHomeStatus(latestOwn._id);
        return;
    }
    const input = document.getElementById("homeStatusFile");
    if (input) input.click();
}

function openHomeStatus(statusId) {
    if (!statusId) return;
    location.href = "/status-view.html?id=" + encodeURIComponent(statusId);
}

async function uploadHomeStatus() {
    if (isUploadingHomeStatus) return;
    const input = document.getElementById("homeStatusFile");
    const file = input && input.files && input.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
        alert("Please choose an image or video.");
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        alert("Status file must be 10MB or smaller.");
        input.value = "";
        return;
    }

    isUploadingHomeStatus = true;
    try {
        const media = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Could not read selected file."));
            reader.readAsDataURL(file);
        });

        const response = await fetch("/api/status/create", {
            method: "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
                username: user.username,
                avatar: user.avatar || "",
                media,
                mediaType: file.type.startsWith("video/") ? "video" : "image",
                text: ""
            })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || "Status upload failed.");
        }

        await loadStatusBar();
        alert("Status uploaded successfully.");
    } catch (error) {
        console.error("HOME STATUS UPLOAD ERROR:", error);
        alert(error.message || "Status upload failed.");
    } finally {
        isUploadingHomeStatus = false;
        if (input) input.value = "";
    }
}

loadStatusBar();
setInterval(() => {
    if (document.visibilityState === "visible") loadStatusBar();
}, 60000);


// =====================================================
// SHARE POST
// =====================================================

function recordDataRewardShare(postId) {
    return fetch("/api/data-rewards/share", {
        method: "POST",
        headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ postId })
    }).then(() => {
        if (typeof updateHomeDataRewardBadge === "function") {
            updateHomeDataRewardBadge();
        }
    }).catch(err => console.error("DATA REWARD SHARE TRACKING ERROR:", err));
}

function showPostShareChooser(postId, url) {
    const encodedUrl = encodeURIComponent(url);
    const message = encodeURIComponent("Check out this post on 2Chat:");
    const fullText = encodeURIComponent("Check out this post on 2Chat: " + url);

    let modal = document.getElementById("postShareChooser");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "postShareChooser";
        modal.className = "post-share-chooser";
        modal.innerHTML = `
            <div class="post-share-backdrop" data-share-close></div>
            <div class="post-share-panel" role="dialog" aria-modal="true" aria-label="Share post">
                <div class="post-share-heading">
                    <strong>Share this post</strong>
                    <button type="button" class="post-share-close" data-share-close aria-label="Close">×</button>
                </div>
                <div class="post-share-options">
                    <button type="button" data-share-target="whatsapp">WhatsApp</button>
                    <button type="button" data-share-target="telegram">Telegram</button>
                    <button type="button" data-share-target="facebook">Facebook</button>
                    <button type="button" data-share-target="x">X</button>
                    <button type="button" data-share-target="sms">SMS</button>
                    <button type="button" data-share-target="copy">Copy link</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
        modal.addEventListener("click", async event => {
            const close = event.target.closest("[data-share-close]");
            if (close) {
                modal.classList.remove("is-open");
                return;
            }

            const choice = event.target.closest("[data-share-target]");
            if (!choice) return;

            const target = choice.dataset.shareTarget;
            let destination = "";
            if (target === "whatsapp") destination = "https://wa.me/?text=" + fullText;
            if (target === "telegram") destination = "https://t.me/share/url?url=" + encodedUrl + "&text=" + message;
            if (target === "facebook") destination = "https://www.facebook.com/sharer/sharer.php?u=" + encodedUrl;
            if (target === "x") destination = "https://twitter.com/intent/tweet?text=" + message + "&url=" + encodedUrl;
            if (target === "sms") destination = "sms:?body=" + fullText;

            if (target === "copy") {
                try {
                    await navigator.clipboard.writeText(url);
                    alert("Post link copied.");
                    recordDataRewardShare(postId);
                } catch (error) {
                    alert("Unable to copy link. Please try another share option.");
                }
                modal.classList.remove("is-open");
                return;
            }

            if (destination) {
                recordDataRewardShare(postId);
                window.open(destination, "_blank", "noopener,noreferrer");
            }
            modal.classList.remove("is-open");
        });
    }

    modal.classList.add("is-open");
}

async function sharePost(postId) {
    const url = window.location.origin + "/post.html?id=" + encodeURIComponent(postId);

    // Use the Android/browser native share sheet whenever it is supported.
    if (navigator.share && (!navigator.canShare || navigator.canShare({ title: "2Chat Post", url }))) {
        try {
            await navigator.share({ title: "2Chat Post", text: "Check out this post on 2Chat", url });
            recordDataRewardShare(postId);
            return;
        } catch (err) {
            if (err && err.name === "AbortError") return;
            console.warn("Native share unavailable; opening share options.", err);
        }
    }

    // Some Android WebViews do not expose navigator.share. Show destinations instead of copying automatically.
    showPostShareChooser(postId, url);
}


// =====================================================
// TOGGLE COMMENT
// =====================================================

function toggleComment(postId) {

    const box = document.getElementById(
        `commentBox-${postId}`
    );

    const comments = document.getElementById(
        `commentsList-${postId}`
    );

    if (!box || !comments) return;

    const isOpen = box.style.display === "flex";

    // Rufe comments na sauran posts
    document.querySelectorAll(".comment-box").forEach(item => {
        item.style.display = "none";
    });

    document.querySelectorAll(".comments-list").forEach(item => {
        item.style.display = "none";
    });

    // Buɗe ko rufe wanda aka danna
    if (!isOpen) {

        box.style.display = "flex";
        comments.style.display = "block";

        const input = document.getElementById(
            `comment-${postId}`
        );

        if (input) {
            setTimeout(() => input.focus(), 50);
        }

    }

}


function toggleComments(postId) {

    const comments = document.getElementById(
        `commentsList-${postId}`
    );

    if (!comments) return;

    comments.style.display =
        comments.style.display === "none"
            ? "block"
            : "none";

}


// =====================================
// AUTO CLOSE COMMENTS WHEN TAPPING OUTSIDE
// =====================================


document.addEventListener("pointerdown", function(event) {

    const target = event.target;

    // Kada a rufe idan an taɓa cikin comments
    if (
        target.closest(".comment-box") ||
        target.closest(".comments-list")
    ) {
        return;
    }

    // Kada a rufe lokacin danna Comment button
    if (
        target.closest('[onclick*="toggleComment"]') ||
        target.closest(".comment-count")
    ) {
        return;
    }

    // Rufe dukkan comment boxes
    document.querySelectorAll(".comment-box").forEach(box => {
        box.style.display = "none";
    });

    // Rufe dukkan comments lists
    document.querySelectorAll(".comments-list").forEach(list => {
        list.style.display = "none";
    });

}, true);
            

// =====================================================
// MEDIA PREVIEW
// =====================================================

const postImageInput =
    document.getElementById("postImage");

const postVideoInput =
    document.getElementById("postVideo");

const postPreviewBox =
    document.getElementById("postPreview");

const postPreviewImage =
    document.getElementById("postPreviewImage");

const postPreviewVideo =
    document.getElementById("postPreviewVideo");


// =====================================================
// PHOTO PREVIEW
// =====================================================

if (postImageInput) {

    postImageInput.addEventListener(
        "change",
        function () {

            const file =
                this.files &&
                this.files[0];

            if (!file) return;


            // Clear video
            if (postVideoInput) {
                postVideoInput.value = "";
            }

            if (postPreviewVideo) {

                postPreviewVideo.pause();

                postPreviewVideo.removeAttribute(
                    "src"
                );

                postPreviewVideo.load();

                postPreviewVideo.style.display =
                    "none";
            }


            // Show image
            const reader =
                new FileReader();

            reader.onload =
                function (e) {

                    if (postPreviewImage) {

                        postPreviewImage.src =
                            e.target.result;

                        postPreviewImage.style.display =
                            "block";
                    }

                    if (postPreviewBox) {

                        postPreviewBox.style.display =
                            "block";
                    }

                };

            reader.readAsDataURL(file);

        }
    );

}


// =====================================================
// VIDEO PREVIEW
// =====================================================

if (postVideoInput) {

    postVideoInput.addEventListener(
        "change",
        function () {

            const file =
                this.files &&
                this.files[0];

            if (!file) return;


            // Clear image
            if (postImageInput) {
                postImageInput.value = "";
            }

            if (postPreviewImage) {

                postPreviewImage.src = "";

                postPreviewImage.style.display =
                    "none";
            }


            // Create temporary video URL
            const videoURL =
                URL.createObjectURL(file);


            if (postPreviewVideo) {

                postPreviewVideo.src =
                    videoURL;

                postPreviewVideo.style.display =
                    "block";

            }


            if (postPreviewBox) {

                postPreviewBox.style.display =
                    "block";

            }

        }
    );

}


// =====================================================
// REMOVE PHOTO / VIDEO
// =====================================================

function removePostMedia() {

    if (postImageInput) {

        postImageInput.value =
            "";

    }


    if (postVideoInput) {

        postVideoInput.value =
            "";

    }


    if (postPreviewImage) {

        postPreviewImage.src =
            "";

        postPreviewImage.style.display =
            "none";

    }


    if (postPreviewVideo) {

        postPreviewVideo.pause();

        postPreviewVideo.removeAttribute(
            "src"
        );

        postPreviewVideo.load();

        postPreviewVideo.style.display =
            "none";

    }


    if (postPreviewBox) {

        postPreviewBox.style.display =
            "none";

    }

}

// =====================================================
// 2CHAT GOALS PROMPT — ENGLISH / HAUSA ROTATION
// Switches language every 30 seconds without moving the header.
// =====================================================
(function initGoalsHeaderPrompt() {
    const prompt = document.getElementById("goalsPrompt");
    const text = document.getElementById("goalsPromptText");
    if (!prompt || !text || prompt.dataset.initialized === "true") return;

    prompt.dataset.initialized = "true";
    const messages = [
        "What do you want to achieve?",
        "Me kake son cimmawa?"
    ];
    let current = 0;
    let rotationTimer = null;

    function rotateGoalsPrompt() {
        prompt.classList.add("is-changing");
        window.setTimeout(() => {
            current = (current + 1) % messages.length;
            text.textContent = messages[current];
            prompt.setAttribute("aria-label", messages[current]);
            prompt.classList.remove("is-changing");
        }, 280);
    }

    function startRotation() {
        if (rotationTimer !== null) return;
        rotationTimer = window.setInterval(rotateGoalsPrompt, 30000);
    }

    function stopRotation() {
        if (rotationTimer === null) return;
        window.clearInterval(rotationTimer);
        rotationTimer = null;
    }

    // Avoid changing the prompt while the page is hidden.
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            stopRotation();
        } else {
            startRotation();
        }
    });

    startRotation();
})();

// =====================================================
// AUTO-HIDE BOTTOM NAVIGATION ON DOWN SCROLL
// Reveal it on upward scroll or when the page returns to the top.
// =====================================================
(function initSmartBottomNavigation() {
    const nav = document.querySelector(".bottom-nav");
    if (!nav || nav.dataset.smartScrollReady === "true") return;

    nav.dataset.smartScrollReady = "true";
    let lastScrollY = Math.max(0, window.scrollY || 0);
    let ticking = false;
    const movementThreshold = 8;

    function updateNavigation() {
        const currentY = Math.max(0, window.scrollY || 0);
        const difference = currentY - lastScrollY;

        if (currentY <= 24) {
            document.body.classList.remove("bottom-nav-hidden");
        } else if (difference > movementThreshold) {
            document.body.classList.add("bottom-nav-hidden");
        } else if (difference < -movementThreshold) {
            document.body.classList.remove("bottom-nav-hidden");
        }

        lastScrollY = currentY;
        ticking = false;
    }

    window.addEventListener("scroll", function () {
        if (!ticking) {
            ticking = true;
            window.requestAnimationFrame(updateNavigation);
        }
    }, { passive: true });

    window.addEventListener("pageshow", function () {
        lastScrollY = Math.max(0, window.scrollY || 0);
        if (lastScrollY <= 24) {
            document.body.classList.remove("bottom-nav-hidden");
        }
    });
})();

// POST IMAGE VIEWER + SAVE TO DEVICE
function openPostImage(src) {
    if (!src) return;
    let viewer = document.getElementById("postImageViewer");
    if (!viewer) {
        viewer = document.createElement("div");
        viewer.id = "postImageViewer";
        viewer.className = "post-image-viewer";
        viewer.innerHTML = '<div class="post-image-viewer-backdrop" onclick="closePostImageViewer()"></div><div class="post-image-viewer-panel" role="dialog" aria-modal="true" aria-label="Photo viewer"><button type="button" class="post-image-viewer-close" onclick="closePostImageViewer()" aria-label="Close photo">&times;</button><img class="post-image-viewer-full" alt="Post photo"><a class="post-image-download" target="_blank" rel="noopener" aria-label="Save photo to device"><i class="fa-solid fa-download"></i> Save photo</a></div>';
        document.body.appendChild(viewer);
    }
    viewer.querySelector(".post-image-viewer-full").src = src;
    let downloadUrl = src;
    if (/res\.cloudinary\.com\//i.test(src) && /\/image\/upload\//i.test(src)) downloadUrl = src.replace(/\/image\/upload\//i, "/image/upload/fl_attachment/");
    const save = viewer.querySelector(".post-image-download");
    save.href = downloadUrl;
    if (!/res\.cloudinary\.com\//i.test(src)) save.setAttribute("download", "2chat-photo"); else save.removeAttribute("download");
    viewer.classList.add("active");
    document.body.style.overflow = "hidden";
}
function closePostImageViewer() {
    const viewer = document.getElementById("postImageViewer");
    if (viewer) viewer.classList.remove("active");
    document.body.style.overflow = "";
}
document.addEventListener("keydown", function(event) { if (event.key === "Escape") closePostImageViewer(); });
