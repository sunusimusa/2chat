(() => {
    const token = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const root = document.getElementById("callHistory");
    if (!token || !user) {
        location.href = "/login.html";
        return;
    }

    const avatarCache = new Map();

    async function getAvatar(username) {
        if (!username) return "/images/default.png";
        if (avatarCache.has(username)) return avatarCache.get(username);
        try {
            const response = await fetch("/api/users/profile/" + encodeURIComponent(username), {
                headers: { Authorization: "Bearer " + token }
            });
            if (!response.ok) return "/images/default.png";
            const data = await response.json();
            const avatar = data && data.user && (data.user.avatar || data.user.profilePicture);
            const result = typeof avatar === "string" && avatar.trim() ? avatar : "/images/default.png";
            avatarCache.set(username, result);
            return result;
        } catch (_) {
            return "/images/default.png";
        }
    }

    async function loadHistory() {
        try {
            const response = await fetch("/api/calls/history", {
                headers: { Authorization: "Bearer " + token }
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.message || "Load failed");
            if (!Array.isArray(data.calls)) throw new Error("Call history response is invalid.");
            if (!data.calls.length) {
                root.innerHTML = '<div class="empty"><i class="fa-solid fa-phone-slash" style="font-size:32px"></i><p>No calls yet</p></div>';
                return;
            }

            const missedCount = data.calls.filter(call => call.status === "missed" && call.receiver === user.username).length;
            root.innerHTML = (missedCount ? '<div class="call-history-alert" role="status"><i class="fa-solid fa-phone-slash" aria-hidden="true"></i> You have ' + missedCount + ' missed call' + (missedCount === 1 ? "" : "s") + '. Check your notifications for details.</div>' : "") + data.calls.map(call => {
                const outgoing = call.caller === user.username;
                const other = outgoing ? call.receiver : call.caller;
                const chatUrl = "/chat.html?user=" + encodeURIComponent(other);
                return '<article class="call-row">' +
                    '<a class="call-person" href="' + chatUrl + '" aria-label="Open chat with ' + String(other).replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '">' +
                    '<img class="call-avatar" src="/images/default.png" alt="" loading="lazy">' +
                    '<span class="details"><span class="name"></span><span class="meta"></span><span class="status"></span></span>' +
                    '</a>' +
                    '<button class="call-back" type="button"><i class="fa-solid fa-phone" aria-hidden="true"></i> Call</button>' +
                    '</article>';
            }).join("");

            const rows = [...root.querySelectorAll(".call-row")];
            await Promise.all(rows.map(async (row, index) => {
                const call = data.calls[index];
                const other = call.caller === user.username ? call.receiver : call.caller;
                const avatar = row.querySelector(".call-avatar");
                avatar.src = await getAvatar(other);
                avatar.onerror = () => { avatar.onerror = null; avatar.src = "/images/default.png"; };

                const personLink = row.querySelector(".call-person");
                personLink.querySelector(".name").textContent = other;
                personLink.querySelector(".meta").textContent = new Date(call.createdAt).toLocaleString();
                personLink.querySelector(".status").textContent =
                    (call.status === "missed" ? "Missed call" : call.status.charAt(0).toUpperCase() + call.status.slice(1)) +
                    (call.durationSeconds ? " · " + Math.floor(call.durationSeconds / 60) + ":" + String(call.durationSeconds % 60).padStart(2, "0") : "");
                row.classList.toggle("missed-call", call.status === "missed" && call.receiver === user.username);
                row.querySelector(".call-back").addEventListener("click", () => {
                    location.href = "/chat.html?user=" + encodeURIComponent(other);
                });
            }));
        } catch (error) {
            console.error("Call history error:", error);
            root.innerHTML = '<p class="empty">Unable to load call history. Please refresh.</p>';
        }
    }
    loadHistory();
})();
