"use strict";

let user = null;
try { user = JSON.parse(localStorage.getItem("user") || "null"); } catch (_) {}
const token = localStorage.getItem("token") || "";
const container = document.getElementById("notifications");

if (!user || !token) {
    location.href = "/login.html";
} else if (container) {
    loadNotifications();
}

async function loadNotifications() {
    container.textContent = "Loading notifications...";
    try {
        const res = await fetch("/api/notifications/" + encodeURIComponent(user.username), {
            headers: { Authorization: "Bearer " + token }
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Unable to load notifications.");
        container.replaceChildren();
        if (!Array.isArray(data.notifications) || data.notifications.length === 0) {
            const empty = document.createElement("h3");
            empty.className = "notifications-empty";
            empty.textContent = "No Notifications Yet";
            container.append(empty);
            return;
        }
        data.notifications.forEach(notification => {
            const item = document.createElement("button");
            item.type = "button";
            item.className = "notification" + (notification.read ? "" : " unread");
            item.setAttribute("aria-label", notification.text || "Open notification");
            const message = document.createElement("h3");
            message.textContent = notification.text || "You have a new notification.";
            const time = document.createElement("div");
            time.className = "time";
            time.textContent = new Date(notification.createdAt).toLocaleString();
            item.append(message, time);
            item.addEventListener("click", () => readNotification(notification));
            container.append(item);
        });
    } catch (error) {
        console.error("Notification Loading Error:", error);
        container.textContent = "Failed to load notifications. Please refresh and try again.";
    }
}

async function readNotification(notification) {
    try {
        const res = await fetch("/api/notifications/read", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
            body: JSON.stringify({ id: notification._id })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || "Unable to mark notification as read.");

        const pageTypes = ["page_post", "page_follow", "page_like", "page_comment"];
        const pageUsername = notification.pageUsername || (notification.type === "page_post" ? notification.sender : "");
        if (pageTypes.includes(notification.type) && pageUsername) {
            const target = "/pages/view.html?username=" + encodeURIComponent(pageUsername) +
                (notification.pagePostId ? "&post=" + encodeURIComponent(notification.pagePostId) : "");
            location.href = target;
            return;
        }
        if (notification.type === "missed_call" && notification.sender) {
            location.href = "/chat.html?user=" + encodeURIComponent(notification.sender);
            return;
        }
        if (["like", "comment", "reply"].includes(notification.type) && notification.postId) {
            location.href = "/post.html?id=" + encodeURIComponent(notification.postId);
            return;
        }
        await loadNotifications();
    } catch (error) {
        console.error("Mark Notification Read Error:", error);
        alert(error.message || "Unable to open notification. Please try again.");
    }
}
