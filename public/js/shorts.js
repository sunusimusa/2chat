const user = JSON.parse(localStorage.getItem("user"));

const container = document.getElementById("shortsContainer");

const viewedVideos = new Set();

let currentVideoId = null;
let currentVisibleVideoId = null;
let currentTab = "foryou";
let watchStart = {};

const creatorCache = {};

// ================= SHORTS MENU ACTIONS =================

function setupShortsMenuActions() {

    const menu = document.getElementById("shortsMenu");

    if (!menu || document.getElementById("shortReportMenuBtn")) {
        return;
    }

    // SHORT OWNER OPTIONS HEADING
    const ownerHeading = document.createElement("div");

    ownerHeading.id = "shortOwnerMenuHeading";
    ownerHeading.className = "shorts-menu-section";
    ownerHeading.innerText = "SHORT OWNER OPTIONS";

    // EDIT MY SHORT BUTTON
    const editBtn = document.createElement("button");

    editBtn.id = "shortEditMenuBtn";
    editBtn.type = "button";
    editBtn.innerHTML = `
        <i class="fa-solid fa-pen-to-square"></i>
        <span>Edit My Short</span>
    `;

    editBtn.addEventListener("click", function () {

        const video = (window.videos || []).find(
            item => String(item._id) === String(currentVisibleVideoId)
        );

        if (
            !user ||
            !video ||
            !video.userId ||
            String(video.userId) !== String(user._id)
        ) {
            alert("You can only edit your own Short.");
            return;
        }

        menu.classList.remove("show");
        openEditShortModal(video);

    });

    // DELETE MY SHORT BUTTON
    const deleteBtn = document.createElement("button");

    deleteBtn.id = "shortDeleteMenuBtn";
    deleteBtn.type = "button";

    deleteBtn.innerHTML = `
        <i class="fa-solid fa-trash"></i>
        <span>Delete My Short</span>
    `;

    deleteBtn.addEventListener("click", function () {

        const video = (window.videos || []).find(
            item => String(item._id) === String(currentVisibleVideoId)
        );

        if (
            !user ||
            !video ||
            !video.userId ||
            String(video.userId) !== String(user._id)
        ) {
            alert("You can only delete your own Short.");
            return;
        }

        menu.classList.remove("show");
        openDeleteShortModal(video);

    });

    // REPORT BUTTON
    const reportBtn = document.createElement("button");

    reportBtn.id = "shortReportMenuBtn";
    reportBtn.type = "button";

    reportBtn.innerHTML = `
        <i class="fa-solid fa-flag"></i>
        <span>Report this Short</span>
    `;

    reportBtn.addEventListener("click", function () {

        const video = (window.videos || []).find(
            item => String(item._id) === String(currentVisibleVideoId)
        );

        if (!video) return;

        menu.classList.remove("show");

        openReportModal(
            "short",
            video._id,
            video.username
        );

    });

    // VIEWS BUTTON
    const viewsBtn = document.createElement("button");

    viewsBtn.id = "shortViewsMenuBtn";
    viewsBtn.type = "button";

    viewsBtn.innerHTML = `
        <i class="fa-solid fa-eye"></i>
        <span id="shortMenuViewsText">Views</span>
    `;

    viewsBtn.addEventListener("click", function () {

        const video = (window.videos || []).find(
            item => String(item._id) === String(currentVisibleVideoId)
        );

        if (!video) return;

        const viewsText = document.getElementById(
            "shortMenuViewsText"
        );

        if (viewsText) {
            viewsText.innerText = "Views: " + video.views;
        }

    });

    menu.appendChild(ownerHeading);
    menu.appendChild(editBtn);
    menu.appendChild(deleteBtn);
    menu.appendChild(reportBtn);
    menu.appendChild(viewsBtn);

    updateShortOwnerMenu();
}

setupShortsMenuActions();
            
async function getCreator(username){

    if(!username){
        return null;
    }

    if(creatorCache[username]){
        return creatorCache[username];
    }

    try{

        const token = localStorage.getItem("token");

        if(!token){
            console.warn("Creator lookup skipped: login token is missing.");
            return null;
        }

        const res = await fetch(
            "/api/users/profile/" +
            encodeURIComponent(username),
            {
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await res.json();

        if(res.ok && data.success && data.user && data.user._id){

            creatorCache[username] = data.user;

            return data.user;

        }

        console.warn(
            "Creator profile lookup failed:",
            data.message || res.status
        );

    }catch(err){

        console.log("Creator profile error:", err);

    }

    return null;
}

function isVideoLikedByUser(video) {

    if (!Array.isArray(video.likes)) {
        return false;
    }

    return video.likes.some(like => {

        if (typeof like === "string") {
            return like === user.username ||
                   like === user._id;
        }

        return (like && like.username) === user.username ||
               (like && like.user && like.user.username) === user.username ||
               (like && like.user) === user._id;

    });
}


// ================= SMART VIDEO DELIVERY =================

const shortHlsPlayers = new Map();
const shortHlsFallbackTimers = new Map();

function getShortNetworkProfile() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const effectiveType = connection && connection.effectiveType
        ? String(connection.effectiveType).toLowerCase()
        : "unknown";
    const saveData = Boolean(connection && connection.saveData);
    const slow = saveData || effectiveType === "slow-2g" ||
        effectiveType === "2g" || effectiveType === "3g";
    return { effectiveType, saveData, slow };
}

function buildOptimizedShortUrl(originalUrl) {
    if (typeof originalUrl !== "string" || !originalUrl.trim()) return "";
    // Use a lighter Cloudinary rendition on constrained mobile connections.
    const profile = getShortNetworkProfile();
    const quality = profile.slow ? "q_auto:eco" : "q_auto";
    return originalUrl.replace(
        "/video/upload/",
        "/video/upload/" + quality + ",f_auto/"
    );
}

function buildShortPosterUrl(originalUrl) {
    if (typeof originalUrl !== "string" || !originalUrl.trim()) return "";
    if (!originalUrl.includes("/video/upload/")) return "";
    // Display the video's first frame while the actual video stream is loading.
    return originalUrl
        .replace("/video/upload/", "/video/upload/so_0,q_auto,f_jpg,w_720/")
        .replace(/\.(mp4|mov|webm)(\?.*)?$/i, ".jpg$2");
}

function buildShortHlsUrl(originalUrl) {
    if (typeof originalUrl !== "string" || !originalUrl.trim()) return "";
    if (!originalUrl.includes("/video/upload/")) return "";
    const hlsUrl = originalUrl
        .replace("/video/upload/", "/video/upload/sp_auto/")
        .replace(/\.(mp4|mov|webm)(\?.*)?$/i, ".m3u8$2");
    return /\.m3u8(\?.*)?$/i.test(hlsUrl) ? hlsUrl : "";
}

function useProgressiveShort(videoElement) {
    if (!videoElement || videoElement.dataset.deliveryMode === "progressive") return;
    const id = videoElement.id.replace("video-", "");
    const oldPlayer = shortHlsPlayers.get(id);
    if (oldPlayer) {
        oldPlayer.destroy();
        shortHlsPlayers.delete(id);
    }
    const timer = shortHlsFallbackTimers.get(id);
    if (timer) {
        clearTimeout(timer);
        shortHlsFallbackTimers.delete(id);
    }
    videoElement.dataset.deliveryMode = "progressive";
    const source = videoElement.dataset.progressiveSrc;
    if (source && videoElement.src !== source) {
        videoElement.src = source;
        videoElement.load();
    }
}

function startShortPlayback(videoElement) {
    if (!videoElement) return;
    const id = videoElement.id.replace("video-", "");
    const hlsUrl = videoElement.dataset.hlsSrc;

    if (videoElement.dataset.deliveryMode === "progressive" &&
        videoElement.dataset.preloadedProgressive === "true") {
        // Upgrade the metadata-preloaded next Short to adaptive HLS when it becomes active.
        videoElement.pause();
        videoElement.removeAttribute("src");
        videoElement.load();
        videoElement.dataset.deliveryMode = "";
        videoElement.dataset.preloadedProgressive = "false";
    }

    if (videoElement.dataset.deliveryMode) {
        // A Short may leave the viewport and be paused, then become visible again.
        // Resume every delivery mode (HLS, native HLS, or progressive) when it re-enters.
        if (videoElement.dataset.shortVisible === "true" && videoElement.paused) {
            videoElement.play().catch(err => console.warn("Short playback resume error:", err));
        }
        return;
    }

    // HLS provides network-adaptive quality where the browser/player supports it.
    if (hlsUrl && window.Hls && Hls.isSupported()) {
        videoElement.dataset.deliveryMode = "hls";
        const networkProfile = getShortNetworkProfile();
        const player = new Hls({
            // Start conservatively on 3G/2G, then let HLS.js adapt as bandwidth is measured.
            startLevel: networkProfile.slow ? 0 : -1,
            capLevelToPlayerSize: true,
            maxBufferLength: networkProfile.slow ? 8 : 12,
            backBufferLength: networkProfile.slow ? 5 : 10,
            abrEwmaDefaultEstimate: networkProfile.slow ? 350000 : 500000,
            enableWorker: true
        });
        shortHlsPlayers.set(id, player);

        player.on(Hls.Events.MEDIA_ATTACHED, () => {
            player.loadSource(hlsUrl);
        });

        player.on(Hls.Events.MANIFEST_PARSED, () => {
            if (videoElement.dataset.shortVisible === "true") {
                videoElement.play().catch(err => console.warn("HLS autoplay error:", err));
            }
        });

        player.on(Hls.Events.ERROR, (event, data) => {
            if (data && data.fatal) {
                console.warn("HLS failed; falling back to optimized progressive video:", data);
                useProgressiveShort(videoElement);
                if (videoElement.dataset.shortVisible === "true") {
                    videoElement.play().catch(err => console.warn("Progressive fallback error:", err));
                }
            }
        });

        player.attachMedia(videoElement);

        // Do not leave the viewer staring at a blank frame if HLS takes too long.
        shortHlsFallbackTimers.set(id, setTimeout(() => {
            if (videoElement.dataset.shortVisible === "true" &&
                videoElement.readyState < 2 &&
                videoElement.dataset.deliveryMode === "hls") {
                console.warn("HLS startup timeout; using progressive delivery.");
                useProgressiveShort(videoElement);
                videoElement.play().catch(err => console.warn("Progressive fallback error:", err));
            }
        }, 7000));
        return;
    }

    // Native HLS is available on some browsers; otherwise use progressive delivery.
    if (hlsUrl && videoElement.canPlayType("application/vnd.apple.mpegurl")) {
        videoElement.dataset.deliveryMode = "native-hls";
        videoElement.src = hlsUrl;
        videoElement.load();
        videoElement.addEventListener("loadeddata", () => {
            if (videoElement.dataset.shortVisible === "true") {
                videoElement.play().catch(err => console.warn("Native HLS playback error:", err));
            }
        }, { once: true });
        return;
    }

    useProgressiveShort(videoElement);
    videoElement.play().catch(err => console.warn("Short autoplay error:", err));
}

function preloadNextShort(currentVideo) {
    const all = Array.from(document.querySelectorAll("#shortsContainer video"));
    const index = all.indexOf(currentVideo);
    const next = all[index + 1];
    if (!next || next.dataset.deliveryMode) return;

    // Keep the next Short's poster visible, but do not request its video file
    // before the viewer actually reaches it. This also avoids MP4 -> HLS reloads.
    next.preload = "none";
}

// ================= LOAD VIDEOS =================

async function loadVideos() {

    try {

        const token = localStorage.getItem("token");

if (!token) {
    alert("Please login again.");
    return;
}

const res = await fetch("/api/shorts/foryou", {
    headers: {
        "Authorization": "Bearer " + token
    }
});

const data = await res.json();

        
        if (!data.success) {

            alert(data.message);

            return;

        }

        container.innerHTML = "";

        const following = user.following || [];

        const savedRes = await fetch("/api/shorts/saved", {
    headers: {
        "Authorization": "Bearer " + token
    }
});

const savedData = await savedRes.json();

const savedVideos = savedData.success && Array.isArray(savedData.videos)
    ? savedData.videos.map(v => String(v._id))
    : [];

        let videos = [...data.videos];

        // Load a specific Short from a shared link
const params = new URLSearchParams(window.location.search);
const sharedVideoId = params.get("video");

if (sharedVideoId) {
    const alreadyLoaded = videos.some(
        video => String(video._id) === String(sharedVideoId)
    );

    if (!alreadyLoaded) {
        try {
            const singleRes = await fetch(
                `/api/shorts/video/${encodeURIComponent(sharedVideoId)}`
            );

            const singleData = await singleRes.json();

            if (singleData.success && singleData.video) {
                videos.unshift(singleData.video);
            }
        } catch (error) {
            console.error("Unable to load shared Short:", error);
        }
    }
}

window.videos = videos;

        const creatorUsernames = [
    ...new Set(
        videos.map(video => video.username)
    )
];

// Load creator profiles in the background. Do not block the Shorts feed.
Promise.all(
    creatorUsernames.map(username => getCreator(username))
).then(() => {
    document.querySelectorAll(".short-avatar").forEach(img => {
        const creator = creatorCache[img.dataset.username];
        if (creator && creator.avatar) img.src = creator.avatar;
        const mark = img.closest(".short-avatar-wrap")?.querySelector(".verified-avatar-mark");
        if (mark) mark.hidden = !(creator && creator.verifiedBadgeActive === true);
    });
}).catch(err => console.warn("Background creator loading failed:", err));

if(currentTab === "following"){

    videos = videos.filter(video =>
    following.includes(video.username) ||
    String(video._id) === String(sharedVideoId)
);
    
}else{

    // For You must follow upload chronology: newest approved Short first.
    // Do not let older videos with more likes/views jump ahead of new uploads.
    videos.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA || String(b._id).localeCompare(String(a._id));
    });

}

// If the page was opened immediately after an upload (or from a shared
// Short link), keep that exact approved video at the top after feed ranking.
if (sharedVideoId) {
    const focusedIndex = videos.findIndex(
        video => String(video._id) === String(sharedVideoId)
    );

    if (focusedIndex > 0) {
        const [focusedVideo] = videos.splice(focusedIndex, 1);
        videos.unshift(focusedVideo);
    }
}

window.videos = videos;

videos.forEach(video => {
    
            container.innerHTML += `

<div class="short">


<video
id="video-${video._id}"
data-progressive-src="${buildOptimizedShortUrl(video.video)}"
data-hls-src="${buildShortHlsUrl(video.video)}"
poster="${buildShortPosterUrl(video.video)}"
playsinline
webkit-playsinline
muted
controls="false"
preload="none"
disablepictureinpicture
disableremoteplayback
ondblclick="doubleLike('${video._id}')"
onclick="togglePlay('${video._id}')"
onended="playNextVideo('${video._id}')">
</video>

<!-- VIDEO PLAYER CONTROLS -->
<div class="short-player-controls"
     onclick="event.stopPropagation()"
     onpointerdown="showShortControls('${video._id}')">
     
    <div class="short-player-time">
        <span id="currentTime-${video._id}">00:00</span>
        <span id="duration-${video._id}">00:00</span>
    </div>

    <input
        type="range"
        class="short-progress"
        id="progress-${video._id}"
        min="0"
        max="1000"
        value="0"
        step="1"
        aria-label="Video progress"
        oninput="seekShort('${video._id}', this.value)"
    >

    <div class="short-player-buttons">

        <button
            type="button"
            onclick="rewindShort(event, '${video._id}')"
            aria-label="Rewind 10 seconds">
            <i class="fa-solid fa-rotate-left"></i>
            <span>10</span>
        </button>

        <button
            type="button"
            onclick="togglePlay('${video._id}')"
            aria-label="Play or pause">
            <i class="fa-solid fa-play"
               id="playIcon-${video._id}"></i>
        </button>

        <button
            type="button"
            onclick="forwardShort(event, '${video._id}')"
            aria-label="Forward 10 seconds">
            <i class="fa-solid fa-rotate-right"></i>
            <span>10</span>
        </button>

    </div>
</div>

<div id="heart-${video._id}" class="heart-animation">
❤️
</div>

<div class="overlay">

    <div class="user-info">

    <div class="creator-info">

        <span class="short-avatar-wrap"><img
            src="${
                (creatorCache[video.username] && creatorCache[video.username].avatar)
                || "/images/default.png"
            }"
            class="short-avatar"
            data-username="${video.username}"
            onclick="openShortProfile('${encodeURIComponent(video.username)}')"
            onerror="this.src='/images/default.png'"
        >
<span class="verified-avatar-mark" title="Verified account" aria-label="Verified account" hidden><i class="fa-solid fa-check" aria-hidden="true"></i></span>
</span>

        <h3
            class="short-username"
            onclick="openShortProfile('${encodeURIComponent(video.username)}')">

            @${video.username}

            <span class="mini-badge">
                ${video.badge || ""}
            </span>

        </h3>

    </div>

        <div class="user-buttons">

            <button class="uploadBtn"
            onclick="location.href='/upload-short.html'">
                +
            </button>

            <button
            id="followBtn-${video.username}"
            class="follow-btn ${
                following.includes(video.username) ? "following" : ""
            }"
            onclick="followUser('${video.username}')">

            ${
                following.includes(video.username)
                ? "✓ Following"
                : "+ Follow"
            }

            </button>

        </div>

    </div>

    <p>${video.caption || ""}</p>

</div>

<div class="actions">

    <!-- LIKE -->
    <button
        id="likeBtn-${video._id}"
        class="like-action ${isVideoLikedByUser(video) ? "liked" : ""}"
        aria-label="Like"
        onclick="likeVideo('${video._id}')">
        <i class="fa-solid fa-thumbs-up"></i>
    </button>
    <span id="likes-${video._id}">${video.likes.length}</span>

    <!-- COMMENT -->
    <button
        id="commentBtn-${video._id}"
        class="comment-action"
        aria-label="Comment"
        onclick="commentVideo('${video._id}')">
        <i class="fa-regular fa-comment"></i>
    </button>
    <span id="comments-${video._id}">${video.comments.length}</span>

    <!-- SHARE -->
    <button
        id="shareBtn-${video._id}"
        class="share-action"
        aria-label="Share"
        onclick="shareVideo('${video._id}')">
        <i class="fa-solid fa-share"></i>
    </button>
    <span id="shares-${video._id}">${video.shares || 0}</span>

    <!-- GIFT -->
    <button
        id="giftBtn-${video._id}"
        class="gift-short-btn"
        aria-label="Gift"
        onclick="openShortGift('${video.username}', '${video._id}')">
        <i class="fa-solid fa-gift"></i>
    </button>
    <span>Gift</span>

    <!-- SAVE -->
    <button
        id="saveBtn-${video._id}"
        class="save-action ${savedVideos.includes(String(video._id)) ? "liked" : ""}"
        aria-label="Save"
        onclick="saveVideo('${video._id}')">
        <i class="fa-solid fa-bookmark"></i>
    </button>
    <span>Save</span>

</div>

`;

 });

    const videoId = sharedVideoId;
        
if(videoId){

    const target =
    document.getElementById("video-" + videoId);

    if(target){

        target.parentElement.scrollIntoView({

            behavior:"smooth"

        });

    }

}

        autoPlayVideos();

// =====================================
// GIFT CONFIRMATION FROM GIFTS PAGE
// =====================================

const giftData =
    sessionStorage.getItem(
        "shortGiftConfirmation"
    );

if (giftData) {

    try {

        const gift =
            JSON.parse(giftData);

        showGiftConfirmation(gift);

        // Kada animation ta sake bayyana
        // idan user ya refresh page
        sessionStorage.removeItem(
            "shortGiftConfirmation"
        );

    } catch (err) {

        console.error(
            "Gift confirmation error:",
            err
        );

        sessionStorage.removeItem(
            "shortGiftConfirmation"
        );

    }

}

    } catch (err) {

        console.error(err);

        alert(err.message);

    }

}

// ================= AUTO PLAY =================

function autoPlayVideos() {
    setupShortPlayerControls();

    const videos = document.querySelectorAll(
        "#shortsContainer video"
    );

    const observer = new IntersectionObserver(entries => {

        entries.forEach(entry => {

            const videoElement = entry.target;

            const id = videoElement.id.replace("video-", "");

            if (entry.isIntersecting) {

                videoElement.dataset.shortVisible = "true";
                videoElement.autoplay = true;
                videoElement.muted = true;
                videoElement.playsInline = true;
                videoElement.preload = "auto";
                startShortPlayback(videoElement);
                preloadNextShort(videoElement);

            // Ajiye ID na Short da ake kallo
             currentVisibleVideoId = id;

              // Sabunta Owner Menu
              updateShortOwnerMenu();

    
                // Fara lissafin lokacin kallo
                if (!watchStart[id]) {
                    watchStart[id] = Date.now();
                }

                // Ƙara view
                if (!viewedVideos.has(id)) {
               viewedVideos.add(id);
                addView(id);
                }

            } else {

                videoElement.dataset.shortVisible = "false";

                // Tsayar da video
                videoElement.pause();
                if (currentVisibleVideoId === id) {
                currentVisibleVideoId = null;
                updateShortOwnerMenu();
                }

                // Lissafa lokacin da aka kalla
                const seconds = Math.floor(
                    (Date.now() - (watchStart[id] || Date.now())) / 1000
                );

                if (seconds > 0) {
                    addWatchTime(id, seconds);
                }

                // Share lokacin kallon da ya gabata
                delete watchStart[id];

            }

        });

    }, {
        threshold: 0.8
    });

    videos.forEach(video => {
        observer.observe(video);
    });

}


// ================= PLAY / PAUSE =================

function formatShortTime(seconds) {
    if (!Number.isFinite(seconds)) return "00:00";

    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);

    return String(mins).padStart(2, "0") + ":" +
           String(secs).padStart(2, "0");
}


function updateShortPlayer(id) {
    const video = document.getElementById("video-" + id);
    const currentTime = document.getElementById("currentTime-" + id);
    const duration = document.getElementById("duration-" + id);
    const progress = document.getElementById("progress-" + id);

    if (!video) return;

    if (currentTime) {
        currentTime.textContent = formatShortTime(video.currentTime);
    }

    if (duration) {
        duration.textContent = formatShortTime(video.duration);
    }

    if (progress && Number.isFinite(video.duration) && video.duration > 0) {
        progress.value = (video.currentTime / video.duration) * 1000;
    }
}


function updateShortPlayIcon(id) {
    const video = document.getElementById("video-" + id);
    const icon = document.getElementById("playIcon-" + id);

    if (!video || !icon) return;

    icon.className = video.paused
        ? "fa-solid fa-play"
        : "fa-solid fa-pause";
}


function togglePlay(id) {
    const video = document.getElementById("video-" + id);

    if (!video) return;

    // First user tap turns sound on for a muted autoplaying Short.
    // A later tap keeps the normal play/pause behavior.
    if (!video.paused && video.muted) {
        video.muted = false;
        updateShortPlayIcon(id);
        return;
    }

    if (video.paused) {
        video.play().catch(error => console.log(error));
    } else {
        video.pause();
    }

    updateShortPlayIcon(id);
}


function seekShort(id, value) {
    const video = document.getElementById("video-" + id);

    if (!video || !Number.isFinite(video.duration)) return;

    video.currentTime = (Number(value) / 1000) * video.duration;

    updateShortPlayer(id);
}


function rewindShort(event, id) {
    event.stopPropagation();

    const video = document.getElementById("video-" + id);

    if (!video) return;

    video.currentTime = Math.max(0, video.currentTime - 10);

    updateShortPlayer(id);
}


function forwardShort(event, id) {
    event.stopPropagation();

    const video = document.getElementById("video-" + id);

    if (!video) return;

    if (!Number.isFinite(video.duration)) return;

    video.currentTime = Math.min(
        video.duration,
        video.currentTime + 10
    );

    updateShortPlayer(id);
}

const shortControlTimers = {};

function showShortControls(id) {
    const video = document.getElementById("video-" + id);
    const panel = document.querySelector(
        `#video-${id} + .short-player-controls`
    );

    if (!video || !panel) return;

    panel.classList.remove("controls-hidden");

    clearTimeout(shortControlTimers[id]);

    if (!video.paused) {
        shortControlTimers[id] = setTimeout(() => {
            panel.classList.add("controls-hidden");
        }, 2500);
    }
}

function setupShortPlayerControls() {
    document.querySelectorAll(".short video").forEach(video => {

        if (video.dataset.controlsBound === "true") return;

        video.dataset.controlsBound = "true";

        const id = video.id.replace("video-", "");

        video.addEventListener("timeupdate", () => {
            updateShortPlayer(id);
        });

        video.addEventListener("loadedmetadata", () => {
            updateShortPlayer(id);
        });

        video.addEventListener("durationchange", () => {
            updateShortPlayer(id);
        });

        video.addEventListener("canplay", () => {
            if (video.dataset.shortVisible === "true" && video.paused) {
                video.play().catch(err => {
                    console.warn("Short playback retry failed:", err);
                });
            }
        });

        video.addEventListener("error", () => {
            console.error("Short video failed to load:", {
                id,
                code: video.error && video.error.code,
                message: video.error && video.error.message,
                source: video.currentSrc || video.src
            });

            // Native HLS can fail on some Android WebViews; recover with optimized MP4.
            if (video.dataset.deliveryMode === "native-hls") {
                useProgressiveShort(video);
                if (video.dataset.shortVisible === "true") {
                    video.play().catch(err => console.warn("Native HLS fallback failed:", err));
                }
            }
        });

        video.addEventListener("play", () => {
    updateShortPlayIcon(id);
    showShortControls(id);
});

video.addEventListener("pause", () => {
    updateShortPlayIcon(id);
    showShortControls(id);
});

    });
}

// ================= LIKE =================

async function likeVideo(id) {
    try {
        const token = localStorage.getItem("token");

        if (!token) {
            alert("Please login again.");
            return;
        }

        const btn = document.getElementById("likeBtn-" + id);

        const res = await fetch("/api/shorts/like", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + token
            },
            body: JSON.stringify({
                videoId: id
            })
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
            alert(data.message || "Unable to like video.");
            return;
        }

        if (btn && typeof data.liked === "boolean") {
            btn.classList.toggle("liked", data.liked);
        }

        const likesElement = document.getElementById("likes-" + id);

        if (likesElement) {
            likesElement.innerText = data.likes;
        }

    } catch (err) {
        console.log("Like error:", err);
    }
}

// ================= COMMENT =================

function commentVideo(id) {

    currentVideoId = id;

    document.querySelectorAll(".comment-action.active")
        .forEach(btn => btn.classList.remove("active"));

    const btn = document.getElementById("commentBtn-" + id);

    if (btn) {
        btn.classList.add("active");
    }

    document.getElementById("commentModal")
        .classList.add("show");

    loadComments(id);
}

function closeComments() {

    document
        .getElementById("commentModal")
        .classList
        .remove("show");

    document.querySelectorAll(".comment-action.active")
        .forEach(btn => btn.classList.remove("active"));

    currentVideoId = null;

}

// ================= SHARE =================

function recordShortShare(id) {
    const token = localStorage.getItem("token");
    return fetch("/api/shorts/share/" + encodeURIComponent(id), {
        method: "PUT",
        headers: { "Authorization": "Bearer " + token }
    }).then(async res => {
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Unable to record share.");
        const count = document.getElementById("shares-" + id);
        if (count) count.innerText = data.shares;
        const button = document.getElementById("shareBtn-" + id);
        if (button) button.classList.add("active");
        return data;
    });
}

function showShortShareChooser(id, url) {
    const encodedUrl = encodeURIComponent(url);
    const shareText = "Watch this Short on 2Chat!";
    const fullText = encodeURIComponent(shareText + " " + url);
    const encodedText = encodeURIComponent(shareText);
    let modal = document.getElementById("shortShareChooser");

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "shortShareChooser";
        modal.className = "short-share-chooser";
        modal.innerHTML = `
            <div class="short-share-backdrop" data-short-share-close></div>
            <div class="short-share-panel" role="dialog" aria-modal="true" aria-label="Share Short">
                <div class="short-share-heading">
                    <strong>Share this Short</strong>
                    <button type="button" class="short-share-close" data-short-share-close aria-label="Close">×</button>
                </div>
                <div class="short-share-options">
                    <button type="button" data-short-share="whatsapp">WhatsApp</button>
                    <button type="button" data-short-share="telegram">Telegram</button>
                    <button type="button" data-short-share="facebook">Facebook</button>
                    <button type="button" data-short-share="x">X</button>
                    <button type="button" data-short-share="sms">SMS</button>
                    <button type="button" data-short-share="copy">Copy link</button>
                </div>
            </div>`;
        document.body.appendChild(modal);

        modal.addEventListener("click", event => {
            const close = event.target.closest("[data-short-share-close]");
            if (close) {
                modal.classList.remove("is-open");
                return;
            }

            const choice = event.target.closest("[data-short-share]");
            if (!choice) return;

            const target = choice.dataset.shortShare;
            let destination = "";
            if (target === "whatsapp") destination = "https://wa.me/?text=" + fullText;
            if (target === "telegram") destination = "https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodedText;
            if (target === "facebook") destination = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
            if (target === "x") destination = "https://twitter.com/intent/tweet?text=" + encodedText + "&url=" + encodeURIComponent(url);
            if (target === "sms") destination = "sms:?body=" + fullText;

            if (target === "copy") {
                if (!navigator.clipboard || !navigator.clipboard.writeText) {
                    alert("Copy is not available on this device. Please use another share option.");
                    return;
                }
                navigator.clipboard.writeText(url).then(() => {
                    alert("Short link copied.");
                    recordShortShare(id).catch(err => console.error("SHORT SHARE TRACKING:", err));
                }).catch(() => alert("Unable to copy link."));
                modal.classList.remove("is-open");
                return;
            }

            if (destination) {
                // Open synchronously from the tap so Android does not block the share window.
                window.open(destination, "_blank", "noopener,noreferrer");
                recordShortShare(id).catch(err => console.error("SHORT SHARE TRACKING:", err));
            }
            modal.classList.remove("is-open");
        });
    }

    modal.classList.add("is-open");
}

async function shareVideo(id) {
    const token = localStorage.getItem("token");
    if (!token) {
        alert("Please login to share this video.");
        return;
    }

    const url = window.location.origin + "/shorts.html?video=" + encodeURIComponent(id);

    if (navigator.share && (!navigator.canShare || navigator.canShare({ title: "2Chat Shorts", url }))) {
        try {
            await navigator.share({
                title: "2Chat Shorts",
                text: "Watch this Short on 2Chat!",
                url
            });
            await recordShortShare(id);
            return;
        } catch (err) {
            if (err && err.name === "AbortError") return;
            console.warn("Native Short share unavailable; opening share options.", err);
        }
    }

    showShortShareChooser(id, url);
}


async function addView(id) {
    try {
        const token = localStorage.getItem("token");

        if (!token) {
            return;
        }

        const res = await fetch(
            "/api/shorts/view/" + encodeURIComponent(id),
            {
                method: "PUT",
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await res.json();

        if (!res.ok || !data.success) {
            return;
        }

        const video = (window.videos || []).find(
            item => String(item._id) === String(id)
        );

        if (video) {
            video.views = data.views;
        }

        const viewsElement = document.getElementById(
            "views-" + id
        );

        if (viewsElement) {
            viewsElement.innerText = data.views;
        }

        if (currentVisibleVideoId === id) {
            const viewsText = document.getElementById(
                "shortMenuViewsText"
            );

            if (viewsText) {
                viewsText.innerText = "Views: " + data.views;
            }
        }

    } catch (err) {
        console.error("Add view error:", err);
    }               
}


function closeComments() {

    document
        .getElementById("commentModal")
        .classList
        .remove("show");

} 

function appendCommentTextWithLinks(container, value) {
    const textValue = String(value || "");
    const urlPattern = /https?:\/\/[^\s<>"']+/gi;
    let lastIndex = 0;
    let match;

    while ((match = urlPattern.exec(textValue)) !== null) {
        container.appendChild(
            document.createTextNode(textValue.slice(lastIndex, match.index))
        );

        let rawUrl = match[0];
        let trailing = "";
        while (/[),.!?;:]$/.test(rawUrl)) {
            trailing = rawUrl.slice(-1) + trailing;
            rawUrl = rawUrl.slice(0, -1);
        }

        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                const link = document.createElement("a");
                link.href = parsed.href;
                link.textContent = rawUrl;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.className = "short-comment-link";
                container.appendChild(link);
            } else {
                container.appendChild(document.createTextNode(rawUrl));
            }
        } catch {
            container.appendChild(document.createTextNode(rawUrl));
        }

        if (trailing) container.appendChild(document.createTextNode(trailing));
        lastIndex = match.index + match[0].length;
    }

    container.appendChild(document.createTextNode(textValue.slice(lastIndex)));
}

function renderComments(comments) {
    const list = document.getElementById("commentList");
    if (!list) return;

    list.replaceChildren();

    if (!Array.isArray(comments) || comments.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.style.textAlign = "center";
        emptyMessage.textContent = "No comments yet.";
        list.appendChild(emptyMessage);
        return;
    }

    comments.forEach((comment, index) => {
        const item = document.createElement("div");
        item.className = "comment-item";

        const username = document.createElement("b");
        username.textContent = "@" + (comment.username || "user");

        const commentText = document.createElement("p");
        appendCommentTextWithLinks(commentText, comment.text || "");

        item.append(username, commentText);

        const actions = document.createElement("div");
        actions.className = "short-comment-actions";

        const replyBtn = document.createElement("button");
        replyBtn.type = "button";
        replyBtn.className = "short-reply-btn";
        replyBtn.textContent = "Reply";

        const replies = Array.isArray(comment.replies) ? comment.replies : [];
        const replyCount = document.createElement("span");
        replyCount.className = "short-reply-count";
        replyCount.textContent = replies.length ? String(replies.length) + " replies" : "";

        actions.append(replyBtn, replyCount);
        item.appendChild(actions);

        const replyList = document.createElement("div");
        replyList.className = "short-replies";

        replies.forEach(reply => {
            const replyItem = document.createElement("div");
            replyItem.className = "short-reply-item";

            const replyUser = document.createElement("b");
            replyUser.textContent = "@" + (reply.username || "user");

            const replyText = document.createElement("p");
            appendCommentTextWithLinks(replyText, reply.text || "");

            replyItem.append(replyUser, replyText);
            replyList.appendChild(replyItem);
        });

        if (replies.length) item.appendChild(replyList);

        const replyForm = document.createElement("form");
        replyForm.className = "short-reply-form";
        replyForm.hidden = true;

        const replyInput = document.createElement("input");
        replyInput.type = "text";
        replyInput.maxLength = 1000;
        replyInput.placeholder = "Write a reply...";

        const sendReplyBtn = document.createElement("button");
        sendReplyBtn.type = "submit";
        sendReplyBtn.textContent = "Send";

        replyForm.append(replyInput, sendReplyBtn);
        item.appendChild(replyForm);

        replyBtn.addEventListener("click", () => {
            replyForm.hidden = !replyForm.hidden;
            if (!replyForm.hidden) replyInput.focus();
        });

        replyForm.addEventListener("submit", event => {
            event.preventDefault();
            sendShortCommentReply(comment._id, replyInput, sendReplyBtn);
        });

        list.appendChild(item);
    });
}

async function sendShortCommentReply(commentId, input, button) {
    const text = input.value.trim();
    if (!text || text.length > 1000 || !currentVideoId || !commentId) return;

    const token = localStorage.getItem("token");
    if (!token) {
        alert("Please login again.");
        return;
    }

    button.disabled = true;
    button.textContent = "Sending...";

    try {
        const response = await fetch("/api/shorts/comment/reply", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + token
            },
            body: JSON.stringify({
                videoId: currentVideoId,
                commentId,
                text
            })
        });

        const data = await response.json();
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Unable to send reply.");
        }

        const video = (window.videos || []).find(
            item => String(item._id) === String(currentVideoId)
        );
        if (video) video.comments = data.comments;

        renderComments(data.comments);
    } catch (error) {
        alert(error.message || "Unable to send reply.");
    } finally {
        button.disabled = false;
        button.textContent = "Send";
    }
}

function loadComments(id) {

    const video = (window.videos || []).find(
        v => String(v._id) === String(id)
    );

    if (!video) {
        renderComments([]);
        return;
    }

    renderComments(video.comments);
}

async function sendComment() {

    const input = document.getElementById("commentText");

    if (!input) return;

    const text = input.value.trim();

    if (!text || text.length > 1000) {
        alert("Comment must be between 1 and 1000 characters.");
        return;
    }

    if (!currentVideoId) {
        alert("No video selected.");
        return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
        alert("Please login again.");
        return;
    }

    try {

        const res = await fetch("/api/shorts/comment", {
            method: "PUT",

            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + token
            },

            body: JSON.stringify({
                videoId: currentVideoId,
                text: text
            })
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
            alert(data.message || "Unable to send comment.");
            return;
        }

        input.value = "";

        renderComments(data.comments);

        const video = (window.videos || []).find(
            v => String(v._id) === String(currentVideoId)
        );

        if (video) {
            video.comments = data.comments;
        }

        const countElement = document.getElementById(
            "comments-" + currentVideoId
        );

        if (countElement) {
            countElement.innerText = data.comments.length;
        }

        closeComments();

    } catch (err) {

        console.error("Send comment error:", err);

        alert("Failed to send comment. Please try again.");

    }
}

async function doubleLike(id){

    const heart =
        document.getElementById("heart-" + id);

    heart.classList.add("show");

    setTimeout(()=>{

        heart.classList.remove("show");

    },500);

    await likeVideo(id);

}

async function followUser(targetUsername){

    if(targetUsername === user.username){
        return;
    }

    try{

        const res = await fetch("/api/users/follow",{

            method:"PUT",

            headers:{
                "Content-Type":"application/json"
            },

            body:JSON.stringify({

                myUsername:user.username,

                targetUsername

            })

        });

        const data = await res.json();

        if(data.success){

            const btn = document.getElementById(
                "followBtn-" + targetUsername
            );

            if(btn.innerText === "+ Follow"){

                btn.innerText = "✓ Following";

                btn.classList.add("following");

                user.following.push(targetUsername);

            }else{

                btn.innerText = "+ Follow";

                btn.classList.remove("following");

                user.following = user.following.filter(
                    u => u !== targetUsername
                );

            }

            localStorage.setItem(
                "user",
                JSON.stringify(user)
            );

        }

    }catch(err){

        console.log(err);

    }

}


// ================= SAVE VIDEO =================

async function saveVideo(id) {
    try {
        const token = localStorage.getItem("token");

        if (!token) {
            alert("Please login again.");
            return;
        }

        const btn = document.getElementById("saveBtn-" + id);

        const res = await fetch("/api/shorts/save", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + token
            },
            body: JSON.stringify({
                videoId: id
            })
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
            alert(data.message || "Unable to save video.");
            return;
        }

        if (btn) {
            btn.classList.toggle("liked", data.saved);
        }

    } catch (err) {
        console.error("Save error:", err);
        alert("Unable to save video. Please try again.");
    }
}


function showForYou(){

    currentTab = "foryou";

    document.getElementById("forYouTab")
        .classList.add("active");

    document.getElementById("followingTab")
        .classList.remove("active");

    loadVideos();

}

function showFollowing(){

    currentTab = "following";

    document.getElementById("followingTab")
        .classList.add("active");

    document.getElementById("forYouTab")
        .classList.remove("active");

    loadVideos();

}


async function addWatchTime(id, seconds) {
    try {
        const token = localStorage.getItem("token");

        if (!token) {
            return;
        }

        if (
            typeof seconds !== "number" ||
            !Number.isFinite(seconds) ||
            seconds <= 0 ||
            seconds > 30
        ) {
            return;
        }

        const res = await fetch(
            "/api/shorts/watch/" + encodeURIComponent(id),
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + token
                },
                body: JSON.stringify({
                    seconds
                })
            }
        );

        const data = await res.json();

        if (!res.ok || !data.success) {
            console.error("Watch time error:", data.message);
        }

    } catch (err) {
        console.error("Add watch time error:", err);
    }
 }


function openShortProfile(username){

    if(!username){
        return;
    }

    window.location.href =
        "/profile.html?username=" +
        username;
}

async function openShortGift(username, videoId) {

    if (!username || !videoId) {
        alert("Creator information is missing.");
        return;
    }

    // Use the creator ID already attached to this Short first.
    // This avoids depending on a separate profile lookup.
    const video = (window.videos || []).find(
        item => String(item._id) === String(videoId)
    );

    let creatorId = video && video.userId
        ? (video.userId._id || video.userId)
        : null;

    // Older Shorts may not have userId saved; resolve it securely
    // through the authenticated profile endpoint as a fallback.
    if (!creatorId) {
        const creator = await getCreator(username);
        creatorId = creator && creator._id;
    }

    if (!creatorId) {
        alert("Unable to find this creator. Please refresh the Shorts page and try again.");
        return;
    }

    window.location.href =
        "/gifts.html?receiverId=" +
        encodeURIComponent(String(creatorId)) +
        "&fromShort=" +
        encodeURIComponent(videoId);
}

function showGiftConfirmation(gift) {

    const videoId = new URLSearchParams(
        window.location.search
    ).get("video");

    // Idan muna kan Short page
    if (videoId) {

        const video = document.getElementById(
            "video-" + videoId
        );

        if (!video) return;

const giftButton = document.getElementById(
    "giftBtn-" + videoId
);

if (giftButton) {
    giftButton.classList.add("active");
}

const short = video.closest(".short");
        
        if (!short) return;

        const animation =
            document.createElement("div");

        animation.className =
            "gift-confirmation";

        animation.innerHTML = `
            <div class="gift-confirmation-icon">
                ${gift.icon}
            </div>

            <strong>
                ${gift.name} Sent!
            </strong>

            <span>
                🎁 Gift sent successfully
            </span>
        `;

        short.appendChild(animation);

        setTimeout(() => {

            animation.classList.add("show");

        }, 50);

        setTimeout(() => {

            animation.classList.remove("show");

            setTimeout(() => {
                animation.remove();
            }, 300);

        }, 2200);

    }
}

function checkReturnedGift() {

    const params =
        new URLSearchParams(
            window.location.search
        );

    const giftType =
        params.get("gift");

    if (!giftType) return;


    const gift =
        GIFTS_FOR_SHORTS.find(
            item => item.type === giftType
        );

    if (!gift) return;


    setTimeout(() => {

        showGiftConfirmation(gift);

    }, 800);

}

// ================= REPORT =================

let reportContentType = null;
let reportContentId = null;
let reportReportedUsername = null;

function openReportModal(contentType, contentId, username){

    reportContentType = contentType;
    reportContentId = contentId;
    reportReportedUsername = username || "";

    const modal =
        document.getElementById("reportModal");

    if(!modal){
        console.error("Report modal not found");
        return;
    }

    const reason =
        document.getElementById("reportReason");

    const description =
        document.getElementById("reportDescription");

    if(reason){
        reason.value = "";
    }

    if(description){
        description.value = "";
    }

    modal.classList.add("active");

}

function closeReportModal(){

    const modal =
        document.getElementById("reportModal");

    if(!modal){
        return;
    }

    modal.classList.remove("active");

    reportContentType = null;
    reportContentId = null;
    reportReportedUsername = null;

}

async function submitReport(){

    const reason =
        (document.getElementById("reportReason") && document.getElementById("reportReason").value);

    const description =
        (document.getElementById("reportDescription") && document.getElementById("reportDescription").value.trim());

    if(!reportContentType || !reportContentId){

        alert("Report information is missing.");

        return;

    }

    if(!reason){

        alert("Please select a reason.");

        return;

    }

    const childSafetyReasons = [
        "child_safety",
        "csam",
        "grooming",
        "sexual_exploitation",
        "sexualization_of_minors"
    ];

    if(
        childSafetyReasons.includes(reason) &&
        !description
    ){

        alert(
            "Please describe the child safety concern."
        );

        return;

    }

    const submitButton =
        document.querySelector(".submit-report-btn");

    if(submitButton){

        submitButton.disabled = true;
        submitButton.innerText = "Submitting...";

    }

    try{

        let reportedUser = null;

        /*
         * Shorts suna dauke da username ne.
         * Backend kuma yana bukatar User ObjectId.
         * Don haka muna dauko creator daga cache.
         */

        if(reportReportedUsername){

            const creator =
                creatorCache[reportReportedUsername];

            if(creator && creator._id){

                reportedUser = creator._id;

            }

        }

        const res = await fetch(
            "/api/reports",
            {
                method:"POST",

                headers:{
                    "Content-Type":"application/json",

                    "Authorization":
    "Bearer " + localStorage.getItem("token")
                },

                body:JSON.stringify({

                    reportedUser,

                    contentType:reportContentType,

                    contentId:reportContentId,

                    reason,

                    description:description || ""

                })
            }
        );


        const responseText = await res.text();

console.log("REPORT STATUS:", res.status);
console.log("REPORT RESPONSE:", responseText);

let data;

try {
    data = JSON.parse(responseText);
} catch (err) {
    console.error("REPORT JSON ERROR:", err);
    alert(
        "Server returned an invalid response. Status: " +
        res.status
    );
    return;
}
        
        if(data.success){

            alert(
                "✅ Report submitted successfully."
            );

            closeReportModal();

        }else{

            alert(
                data.message ||
                "Failed to submit report."
            );

        }

    }catch(err){

        console.error(
            "Submit report error:",
            err
        );

        alert(
            "Failed to submit report. Please try again."
        );

    }finally{

        if(submitButton){

            submitButton.disabled = false;
            submitButton.innerText = "Submit Report";

        }

    }

 }

// =====================================
// BOTTOM SHORT COMMENT BAR
// =====================================

const commentInput = document.getElementById(
    "shortCommentText"
);

const sendButton = document.getElementById(
    "shortCommentSend"
);

const avatar = document.getElementById(
    "shortCommentAvatar"
);

// Nuna hoton mai amfani
if (avatar && user) {

    avatar.src = user.avatar || "/images/default.png";

    avatar.onerror = function () {
        this.src = "/images/default.png";
    };

}

// Aika comment
async function sendShortComment() {

    const text = commentInput.value.trim();

    if (!text) return;

    if (!currentVisibleVideoId) {
        alert("No active Short selected.");
        return;
    }

    const oldInput = document.getElementById("commentText");

    if (!oldInput) {
        alert("Comment system is unavailable.");
        return;
    }

    currentVideoId = currentVisibleVideoId;

    oldInput.value = text;

    sendButton.disabled = true;

    try {

        await sendComment();

        if (oldInput.value === "") {
            commentInput.value = "";
        }

    } finally {

        sendButton.disabled = false;

    }

}

// Danna Send
if (sendButton) {

    sendButton.addEventListener(
        "click",
        sendShortComment
    );

}

// Danna Enter domin aikawa
if (commentInput) {

    commentInput.addEventListener(
        "keydown",
        function (event) {

            if (event.key === "Enter") {

                event.preventDefault();

                sendShortComment();

            }

        }
    );

}

// ================= PLAY NEXT SHORT =================

function playNextVideo(currentId) {

    const currentShort = document
        .getElementById("video-" + currentId);

    if (!currentShort) return;

    const currentContainer = currentShort.closest(".short");

    if (!currentContainer) return;

    const nextContainer = currentContainer.nextElementSibling;

    if (!nextContainer) {
        console.log("No next Short available.");
        return;
    }

    const nextVideo = nextContainer.querySelector("video");

    if (!nextVideo) return;

    nextContainer.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    setTimeout(() => {
        nextVideo.play().catch(error => {
            console.log("Autoplay blocked:", error);
        });
    }, 500);
}


function updateShortOwnerMenu() {

    const video = (window.videos || []).find(
        item => String(item._id) === String(currentVisibleVideoId)
    );

    const isOwner = !!(
        user &&
        video &&
        video.userId &&
        user._id &&
        String(video.userId) === String(user._id)
    );

    const heading = document.getElementById("shortOwnerMenuHeading");
    const editBtn = document.getElementById("shortEditMenuBtn");
    const deleteBtn = document.getElementById("shortDeleteMenuBtn");

    [heading, editBtn, deleteBtn].forEach(element => {
        if (element) {
            element.style.display = isOwner ? "" : "none";
        }
    });
}


// ========================================
// OPEN EDIT SHORT MODAL
// ========================================

let editingShortId = null;
let deletingShortId = null;

function openEditShortModal(video) {

    if (
        !video ||
        !user ||
        !video.userId ||
        String(video.userId) !== String(user._id)
    ) {
        alert("You can only edit your own Short.");
        return;
    }

    editingShortId = video._id;

    document.getElementById("editShortCaption").value =
        video.caption || "";

    document.getElementById("editShortHashtags").value =
        Array.isArray(video.hashtags)
            ? video.hashtags.map(tag => "#" + tag).join(" ")
            : "";

    document.getElementById("editShortModal").classList.add("show");
}


// ========================================
// CLOSE EDIT SHORT MODAL
// ========================================

function closeEditShortModal() {

    var editShortModalElement = document.getElementById("editShortModal");
    if (editShortModalElement) editShortModalElement.classList.remove("show");

    editingShortId = null;
}


// ========================================
// OPEN DELETE SHORT MODAL
// ========================================

function openDeleteShortModal(video) {

    if (
        !video ||
        !user ||
        !video.userId ||
        String(video.userId) !== String(user._id)
    ) {
        alert("You can only delete your own Short.");
        return;
    }

    deletingShortId = video._id;

    document.getElementById("deleteShortModal")
        .classList.add("show");
}


// ========================================
// CLOSE DELETE SHORT MODAL
// ========================================

function closeDeleteShortModal() {

    var deleteShortModalElement = document.getElementById("deleteShortModal");
    if (deleteShortModalElement) deleteShortModalElement.classList.remove("show");

    deletingShortId = null;
}


async function saveEditedShort() {

    if (!editingShortId) return;

    const video = (window.videos || []).find(
        item => String(item._id) === String(editingShortId)
    );

    if (
        !video ||
        !user ||
        !video.userId ||
        String(video.userId) !== String(user._id)
    ) {
        alert("You are not authorized to edit this Short.");
        return;
    }

    const caption = document.getElementById("editShortCaption").value.trim();
    const hashtags = document.getElementById("editShortHashtags").value.trim();

    if (caption.length > 1000) {
        alert("Caption must not exceed 1000 characters.");
        return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
        alert("Please log in again.");
        return;
    }

    const saveBtn = document.getElementById("saveEditedShortBtn");

    try {

        saveBtn.disabled = true;
        saveBtn.innerText = "Saving...";

        const response = await fetch(
            `/api/shorts/${encodeURIComponent(editingShortId)}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    caption,
                    hashtags
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Unable to update Short.");
        }

        video.caption = data.video.caption;
        video.hashtags = data.video.hashtags;

        const videoElement = document.getElementById(
            "video-" + editingShortId
        );

        const shortElement = (videoElement ? videoElement.closest(".short") : null);
        const captionElement = (shortElement ? shortElement.querySelector(".overlay p") : null);

        if (captionElement) {
            captionElement.textContent = video.caption;
        }

        closeEditShortModal();

        alert("Short updated successfully.");

    } catch (error) {

        console.error("EDIT SHORT ERROR:", error);
        alert(error.message || "Unable to update Short.");

    } finally {

        saveBtn.disabled = false;
        saveBtn.innerText = "Save Changes";

    }
} 


async function confirmDeleteShort() {

    if (!deletingShortId) return;

    const videoId = deletingShortId;

    const video = (window.videos || []).find(
        item => String(item._id) === String(videoId)
    );

    if (
        !video ||
        !user ||
        !video.userId ||
        String(video.userId) !== String(user._id)
    ) {
        alert("You are not authorized to delete this Short.");
        return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
        alert("Please log in again.");
        return;
    }

    const deleteBtn = document.getElementById(
        "confirmDeleteShortBtn"
    );

    try {

        deleteBtn.disabled = true;
        deleteBtn.innerText = "Deleting...";

        const response = await fetch(
            `/api/shorts/${encodeURIComponent(videoId)}`,
            {
                method: "DELETE",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.message || "Unable to delete Short."
            );
        }

        // Remove from local video list
        window.videos = (window.videos || []).filter(
            item => String(item._id) !== String(videoId)
        );

        // Remove video element from page
        const videoElement = document.getElementById(
            "video-" + videoId
        );

        const shortElement = (videoElement ? videoElement.closest(".short") : null);

        if (shortElement) {
            shortElement.remove();
        }

        // Clear current video references
        if (String(currentVisibleVideoId) === String(videoId)) {
            currentVisibleVideoId = null;
        }

        if (String(currentVideoId) === String(videoId)) {
            currentVideoId = null;
        }

        closeDeleteShortModal();

        var shortsMenuElement = document.getElementById("shortsMenu");
        if (shortsMenuElement) shortsMenuElement.classList.remove("show");

        // Scroll to another remaining Short
        const remainingShort = document.querySelector(
            "#shortsContainer .short"
        );

        if (remainingShort) {
            remainingShort.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

        alert("Your Short has been deleted successfully.");

    } catch (error) {

        console.error("DELETE SHORT ERROR:", error);
        alert(error.message || "Unable to delete Short.");

    } finally {

        deleteBtn.disabled = false;
        deleteBtn.innerText = "Delete Short";

    }
}

// ================= LOAD =================

loadVideos();
