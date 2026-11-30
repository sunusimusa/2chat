const user = JSON.parse(localStorage.getItem("user") || "null");

let allRequests = [];

async function loadRequests() {
    const container = document.getElementById("requests");

    if (!user || !user.username) {
        container.textContent = "Please log in again to view friend requests.";
        return;
    }

    container.textContent = "Loading friend requests...";

    try {
        const res = await fetch(
            `/api/friends/requests/${encodeURIComponent(user.username)}`
        );
        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.message || "Could not load friend requests.");
        }

        allRequests = Array.isArray(data.requests) ? data.requests : [];
        renderRequests();
    } catch (error) {
        console.error("LOAD FRIEND REQUESTS ERROR:", error);
        container.textContent = error.message || "Unable to load friend requests.";
    }
}

function renderRequests() {
    const container = document.getElementById("requests");
    const searchInput = document.getElementById("requestSearch");
    const query = (searchInput?.value || "").trim().toLowerCase();

    const filtered = allRequests.filter(request =>
        String(request.sender || "").toLowerCase().includes(query)
    );

    container.replaceChildren();

    if (allRequests.length === 0) {
        const empty = document.createElement("p");
        empty.className = "request-empty";
        empty.textContent = "You have no friend requests yet.";
        container.appendChild(empty);
        return;
    }

    if (filtered.length === 0) {
        const empty = document.createElement("p");
        empty.className = "request-empty";
        empty.textContent = "No friend requests match your search.";
        container.appendChild(empty);
        return;
    }

    filtered.forEach(request => {
        const card = document.createElement("div");
        card.className = "request-card";

        const sender = document.createElement("div");
        sender.className = "request-sender";
        sender.textContent = "@" + String(request.sender || "Unknown user");

        const actions = document.createElement("div");
        actions.className = "request-actions";

        const acceptButton = document.createElement("button");
        acceptButton.type = "button";
        acceptButton.className = "request-accept";
        acceptButton.textContent = "Accept";
        acceptButton.addEventListener("click", () => respondToRequest(request._id, "accept", acceptButton));

        const rejectButton = document.createElement("button");
        rejectButton.type = "button";
        rejectButton.className = "request-reject";
        rejectButton.textContent = "Reject";
        rejectButton.addEventListener("click", () => respondToRequest(request._id, "reject", rejectButton));

        actions.append(acceptButton, rejectButton);
        card.append(sender, actions);
        container.appendChild(card);
    });
}

async function respondToRequest(id, action, button) {
    if (!id) return;

    const buttons = button.closest(".request-card")?.querySelectorAll("button");
    buttons?.forEach(item => item.disabled = true);

    try {
        const res = await fetch(`/api/friends/${action}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ requestId: id })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.message || "Could not update this request.");
        }

        allRequests = allRequests.filter(request => String(request._id) !== String(id));
        renderRequests();
    } catch (error) {
        console.error("FRIEND REQUEST ACTION ERROR:", error);
        alert(error.message || "Something went wrong. Please try again.");
        buttons?.forEach(item => item.disabled = false);
    }
}

document.getElementById("requestSearch")?.addEventListener("input", renderRequests);

loadRequests();
