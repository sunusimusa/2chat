const searchParams = new URLSearchParams(window.location.search);
let searchType = searchParams.get("type") === "users" ? "users" : "shorts";
let searchRequestId = 0;

// ===============================
// ELEMENTS
// ===============================

const searchInput =
    document.getElementById("searchInput");

const results =
    document.getElementById("results");

const searchTitle =
    document.getElementById("searchTitle");

const clearSearch =
    document.getElementById("clearSearch");


// ===============================
// SWITCH SEARCH TYPE
// ===============================

function switchSearchType(type) {
    searchRequestId++;

    if (!searchInput || !searchTitle) return;

    if (type !== "shorts" && type !== "users") return;

    const shortsTab = document.getElementById("shortsTab");
    const usersTab = document.getElementById("usersTab");

    if (!shortsTab || !usersTab) return;

    searchType = type;

    shortsTab.classList.toggle("active", type === "shorts");
    usersTab.classList.toggle("active", type === "users");

    if (type === "shorts") {
        searchTitle.textContent = "Search Shorts";
        searchInput.placeholder = "Search Shorts or #hashtag...";
    } else {
        searchTitle.textContent = "Search Users";
        searchInput.placeholder = "Search username...";
    }

    searchInput.focus();
}

// ===============================
// PERFORM SEARCH
// ===============================
async function performSearch() {
    const requestId = ++searchRequestId;

    if (!searchInput || !results) return;

    const keyword = searchInput.value
        .trim()
        .replace(/^#/, "")
        .trim();

    if (!keyword) {
        showNoResults("Type something to search.");
        return;
    }

    if (keyword.length < 2 || keyword.length > 50) {
        showNoResults(
            "Search must be between 2 and 50 characters."
        );
        return;
    }

    showLoading();

    if (searchType === "users") {
        await searchUsers(keyword, requestId);
    } else {
        await searchShorts(keyword, requestId);
    }
    }

// ===============================
// SEARCH SHORTS
// ===============================

async function searchShorts(keyword, requestId) {
    try {
        const res = await fetch(
            "/api/shorts/search/" +
            encodeURIComponent(keyword)
        );

        if (requestId !== searchRequestId) return;

        if (!res.ok) {
            throw new Error("Shorts search request failed.");
        }

        const data = await res.json();

        if (requestId !== searchRequestId) return;

        if (
            data.success &&
            Array.isArray(data.videos) &&
            data.videos.length > 0
        ) {
            renderShorts(data.videos);
        } else {
            showNoResults("No Shorts found 😢");
        }

    } catch (err) {
        if (requestId !== searchRequestId) return;

        console.error("Search Shorts Error:", err);
        showError();
    }
}

// ===============================
// SEARCH USERS
// ===============================
async function searchUsers(keyword, requestId) {
    try {
        const token = localStorage.getItem("token");
        if (!token) {
            window.location.href = "/login.html";
            return;
        }

        const res = await fetch(
            "/api/users/search/" +
            encodeURIComponent(keyword),
            {
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        if (requestId !== searchRequestId) return;

        if (!res.ok) {
            throw new Error("Users search request failed.");
        }

        const data = await res.json();

        if (requestId !== searchRequestId) return;

        if (
            data.success &&
            Array.isArray(data.users) &&
            data.users.length > 0
        ) {
            renderUsers(data.users);
        } else {
            showNoResults("No users found 😢");
        }

    } catch (err) {
        if (requestId !== searchRequestId) return;

        console.error("Search Users Error:", err);
        showError();
    }
}

// ===============================
// RENDER SHORTS
// ===============================

function renderShorts(videos) {
    results.replaceChildren();

    videos.forEach(video => {
        const id = String(video._id || "");
        if (!id) return;

        const card = document.createElement("div");
        card.className = "video-card";

        card.addEventListener("click", () => {
            openShort(id);
        });

        const wrapper = document.createElement("div");
        wrapper.className = "video-wrapper";

        const videoElement = document.createElement("video");

        let videoUrl = "";

        try {
            const parsedUrl = new URL(
                String(video.video || ""),
                window.location.origin
            );

            if (
                parsedUrl.protocol === "https:" ||
                (
                    parsedUrl.protocol === "http:" &&
                    parsedUrl.origin === window.location.origin
                )
            ) {
                videoUrl = parsedUrl.href;
            }
        } catch (err) {
            console.warn("Invalid video URL:", err);
        }

        if (videoUrl) {
            videoElement.src = videoUrl;
        } else {
            videoElement.setAttribute("aria-label", "Video unavailable");
        }

        videoElement.muted = true;
        videoElement.playsInline = true;
        videoElement.preload = "metadata";
        videoElement.controls = true;

        videoElement.addEventListener("click", event => {
            event.stopPropagation();
        });

        const playIcon = document.createElement("div");
        playIcon.className = "play-icon";

        const playIconElement = document.createElement("i");
        playIconElement.className = "fa-solid fa-play";

        playIcon.appendChild(playIconElement);

        wrapper.append(videoElement, playIcon);

        const info = document.createElement("div");
        info.className = "video-info";

        const heading = document.createElement("h3");

        const userIcon = document.createElement("i");
        userIcon.className = "fa-solid fa-user";

        const username = document.createElement("span");
        username.textContent =
            " @" + String(video.username || "Unknown");

        heading.append(userIcon, username);

        const caption = document.createElement("p");
        caption.className = "caption";
        caption.textContent = String(video.caption || "");

        const stats = document.createElement("div");
        stats.className = "video-stats";

        const likes = Array.isArray(video.likes)
            ? video.likes.length
            : Number(video.likes) || 0;

        const views = Number(video.views) || 0;

        const likesElement = document.createElement("span");
        likesElement.textContent = "❤️ " + likes;

        const viewsElement = document.createElement("span");
        viewsElement.textContent = "👁 " + views;

        stats.append(likesElement, viewsElement);

        info.append(heading, caption, stats);

        if (Array.isArray(video.hashtags) && video.hashtags.length) {
            const tags = document.createElement("div");
            tags.className = "tags";

            video.hashtags.forEach(tag => {
                const tagElement = document.createElement("span");
                tagElement.textContent =
                    "#" + String(tag).replace(/^#/, "");

                tags.appendChild(tagElement);
            });

            info.appendChild(tags);
        }

        card.append(wrapper, info);
        results.appendChild(card);
    });
    }
             
// ===============================
// RENDER USERS
// ===============================

function renderUsers(users) {
    results.replaceChildren();

    users.forEach(user => {
        const usernameValue = String(user.username || "").trim();

        if (!usernameValue) return;

        const card = document.createElement("div");
        card.className = "user-card";

        card.addEventListener("click", event => {
            if (event.target.closest(".search-follow-btn")) return;
            openProfile(usernameValue);
        });

        const avatar = document.createElement("img");
        avatar.className = "user-avatar";
        avatar.alt = "User avatar";
        avatar.loading = "lazy";

        let avatarUrl = "/images/default.png";

        try {
            const parsedUrl = new URL(
                String(user.avatar || ""),
                window.location.origin
            );

            if (
                parsedUrl.protocol === "https:" ||
                (
                    parsedUrl.protocol === "http:" &&
                    parsedUrl.origin === window.location.origin
                )
            ) {
                avatarUrl = parsedUrl.href;
            }
        } catch (err) {
            console.warn("Invalid avatar URL:", err);
        }

        avatar.src = avatarUrl;

        avatar.addEventListener("error", () => {
            avatar.src = "/images/default.png";
        }, { once: true });

        const details = document.createElement("div");
        details.className = "user-details";

        const heading = document.createElement("h3");
        heading.textContent = "@" + usernameValue;

        const name = document.createElement("p");
        name.className = "user-name";
        name.textContent = String(
            user.name || user.displayName || usernameValue
        );

        details.append(heading, name);

        if (user.bio) {
            const bio = document.createElement("p");
            bio.className = "user-bio";
            bio.textContent = String(user.bio);

            details.appendChild(bio);
        }

        const arrow = document.createElement("i");
        arrow.className = "fa-solid fa-chevron-right user-arrow";

        // FOLLOW BUTTON: follow directly from search results
        const followBtn = document.createElement("button");
        followBtn.className = "search-follow-btn";

        let currentUser = {};
        try {
            currentUser = JSON.parse(localStorage.getItem("user") || "{}");
        } catch (e) {
            currentUser = {};
        }

        const followingList = Array.isArray(currentUser.following)
            ? currentUser.following : [];

        const alreadyFollowing = followingList.some(name =>
            String(name).toLowerCase() === usernameValue.toLowerCase()
        );

        followBtn.textContent = alreadyFollowing ? "Following" : "Follow";
        followBtn.classList.toggle("is-following", alreadyFollowing);

        followBtn.addEventListener("click", async event => {
            event.stopPropagation();

            const token = localStorage.getItem("token");
            if (!token) {
                window.location.href = "/login.html";
                return;
            }

            followBtn.disabled = true;
            const previousLabel = followBtn.textContent;
            followBtn.textContent = "Please wait...";

            try {
                const response = await fetch("/api/users/follow", {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": "Bearer " + token
                    },
                    body: JSON.stringify({
                        myUsername: currentUser.username,
                        targetUsername: usernameValue
                    })
                });

                const followData = await response.json();

                if (!response.ok || !followData.success) {
                    throw new Error(followData.message || "Follow update failed.");
                }

                if (!Array.isArray(currentUser.following)) {
                    currentUser.following = [];
                }

                const index = currentUser.following.findIndex(name =>
                    String(name).toLowerCase() === usernameValue.toLowerCase()
                );

                if (followData.action === "unfollow") {
                    if (index >= 0) currentUser.following.splice(index, 1);
                    followBtn.textContent = "Follow";
                    followBtn.classList.remove("is-following");
                } else {
                    if (index < 0) currentUser.following.push(usernameValue);
                    followBtn.textContent = "Following";
                    followBtn.classList.add("is-following");
                }

                localStorage.setItem("user", JSON.stringify(currentUser));
            } catch (error) {
                alert(error.message || "Unable to update follow status.");
                followBtn.textContent = previousLabel;
            } finally {
                followBtn.disabled = false;
            }
        });

        card.append(avatar, details, arrow, followBtn);

        results.appendChild(card);
    });
    }

// ===============================
// OPEN SHORT
// ===============================

function openShort(id){

    if(!id){
        return;
    }


    window.location.href =
        "/shorts.html?video=" +
        encodeURIComponent(id);

}


// ===============================
// OPEN PROFILE
// ===============================

function openProfile(username){

    if(!username){
        return;
    }


    window.location.href =
        "/profile.html?username=" +
        encodeURIComponent(username);

}


// ===============================
// LOADING
// ===============================


function showLoading() {
    results.replaceChildren();

    const container = document.createElement("div");
    container.className = "loading";

    const icon = document.createElement("i");
    icon.className = "fa-solid fa-spinner fa-spin";

    const message = document.createElement("p");
    message.textContent = "Searching...";

    container.append(icon, message);
    results.appendChild(container);
}

// ===============================
// NO RESULTS
// ===============================


function showNoResults(message) {
    results.replaceChildren();

    const container = document.createElement("div");
    container.className = "empty-state";

    const icon = document.createElement("i");
    icon.className = "fa-regular fa-face-frown";

    const heading = document.createElement("h3");
    heading.textContent = String(message);

    const paragraph = document.createElement("p");
    paragraph.textContent = "Try another search.";

    container.append(icon, heading, paragraph);
    results.appendChild(container);
}


// ===============================
// ERROR
// ===============================

function showError() {
    results.replaceChildren();

    const container = document.createElement("div");
    container.className = "empty-state error";

    const icon = document.createElement("i");
    icon.className = "fa-solid fa-triangle-exclamation";

    const heading = document.createElement("h3");
    heading.textContent = "Search failed";

    const paragraph = document.createElement("p");
    paragraph.textContent = "Please try again.";

    container.append(icon, heading, paragraph);
    results.appendChild(container);
}

// ===============================
// CLEAR
// ===============================

if (clearSearch && searchInput && results) {
    clearSearch.addEventListener("click", () => {
        searchRequestId++;

        searchInput.value = "";

        results.replaceChildren();

        const container = document.createElement("div");
        container.className = "empty-state";

        const icon = document.createElement("i");
        icon.className = "fa-solid fa-magnifying-glass";

        const heading = document.createElement("h3");
        heading.textContent = "Search 2Chat";

        const paragraph = document.createElement("p");
        paragraph.textContent =
            "Find Shorts, hashtags and users.";

        container.append(icon, heading, paragraph);
        results.appendChild(container);

        searchInput.focus();
    });
}

// ===============================
// ENTER TO SEARCH
// ===============================

if (searchType === "users") {
    switchSearchType("users");
}

const initialQuery = searchParams.get("q");
if (initialQuery && searchInput) {
    searchInput.value = initialQuery;
    performSearch();
}

if (searchInput) {
    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            performSearch();
        }
    });
}
