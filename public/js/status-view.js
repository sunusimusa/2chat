const user = JSON.parse(localStorage.getItem("user") || "null");
const params = new URLSearchParams(window.location.search);
const id = params.get("id");
const STATUS_DURATION = 5000;
let elapsed = 0, lastTick = 0, timerFrame = null, isPaused = false, statusLoaded = false;
const progressBar = document.getElementById("progressBar");
const viewer = document.querySelector(".viewer");
const replyInput = document.getElementById("reply");
const statusVideo = document.getElementById("statusVideo");

async function loadStatus() {
    try {
        if (!id) throw new Error("Status ID is missing.");
        const response = await fetch("/api/status/view/" + encodeURIComponent(id));
        const result = await response.json();
        if (!response.ok || !result.success || !result.status) throw new Error(result.message || "Status not found.");

        const status = result.status;
        document.getElementById("avatar").src = status.avatar || "/images/default.png";
        document.getElementById("username").textContent = status.username || "User";
        document.getElementById("time").textContent = new Date(status.createdAt).toLocaleString();

        const image = document.getElementById("statusImage");
        const textPanel = document.getElementById("statusText");
        if (status.mediaType === "video" && status.media) {
            statusVideo.src = status.media;
            statusVideo.style.display = "block";
            statusVideo.addEventListener("play", resumeProgress);
            statusVideo.addEventListener("pause", pauseProgress);
            statusVideo.addEventListener("ended", finishStatus);
        } else if (status.mediaType === "text" || (!status.media && status.text)) {
            textPanel.textContent = status.text || "";
            textPanel.style.display = "flex";
        } else if (status.media) {
            image.src = status.media;
            image.style.display = "block";
        } else {
            throw new Error("This status has no content.");
        }

        const viewResponse = await fetch("/api/status/view/" + encodeURIComponent(id), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: user && user.username })
        });
        const viewResult = await viewResponse.json();
        const totalViews = Number(viewResult.views ?? status.views?.length ?? 0);
        document.getElementById("viewCount").textContent = totalViews + (totalViews === 1 ? " view" : " views");

        statusLoaded = true;
        startProgress();
    } catch (error) {
        console.error("STATUS VIEW ERROR:", error);
        alert(error.message || "Unable to open status.");
        history.back();
    }
}

function startProgress() {
    if (!statusLoaded || timerFrame !== null || elapsed >= STATUS_DURATION) return;
    isPaused = false;
    lastTick = performance.now();
    timerFrame = requestAnimationFrame(tickProgress);
}
function tickProgress(now) {
    if (isPaused) { timerFrame = null; return; }
    elapsed += now - lastTick;
    lastTick = now;
    progressBar.style.width = Math.min(100, elapsed / STATUS_DURATION * 100) + "%";
    if (elapsed >= STATUS_DURATION) { timerFrame = null; finishStatus(); return; }
    timerFrame = requestAnimationFrame(tickProgress);
}
function pauseProgress() {
    if (!statusLoaded || isPaused) return;
    isPaused = true;
    if (timerFrame !== null) { cancelAnimationFrame(timerFrame); timerFrame = null; }
}
function resumeProgress() {
    if (!statusLoaded || !isPaused) return;
    isPaused = false;
    lastTick = performance.now();
    timerFrame = requestAnimationFrame(tickProgress);
}
function finishStatus() {
    pauseProgress();
    if (statusVideo && !statusVideo.paused) statusVideo.pause();
    history.back();
}
viewer.addEventListener("pointerdown", pauseProgress);
viewer.addEventListener("pointerup", resumeProgress);
viewer.addEventListener("pointercancel", resumeProgress);
viewer.addEventListener("pointerleave", resumeProgress);
replyInput.addEventListener("focus", pauseProgress);
replyInput.addEventListener("blur", resumeProgress);
document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseProgress();
    else if (document.activeElement !== replyInput && (!statusVideo || !statusVideo.paused)) resumeProgress();
});
function replyStatus() {
    const text = replyInput.value.trim();
    if (!text) return;
    alert("Status replies are not connected to messaging yet.");
}
loadStatus();
