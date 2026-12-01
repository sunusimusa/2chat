const token = localStorage.getItem("token");
let rewardState = null;

function rewardHeaders() {
    return {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
    };
}

async function rewardRequest(path, body) {
    const response = await fetch("/api/data-rewards/" + path, {
        method: body ? "POST" : "GET",
        headers: rewardHeaders(),
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
        throw new Error(data.message || "Request failed.");
    }
    return data;
}

function setBox(boxName, box, label) {
    const progress = document.getElementById(boxName + "Progress");
    const bar = document.getElementById(boxName + "Bar");
    const button = document.querySelector('[data-box="' + boxName + '"]');
    if (progress) progress.textContent = box.progress + " / " + box.target + " " + label;
    if (bar) bar.style.width = Math.min(100, (box.progress / box.target) * 100) + "%";
    if (button) {
        button.disabled = !box.complete || box.claimed;
        button.textContent = box.claimed ? "Claimed today" : (box.complete ? "Claim " + box.amountMB + "MB" : "Complete " + box.target + " " + label);
    }
}

function renderRewards(data) {
    rewardState = data;
    document.getElementById("balanceMB").textContent = data.balanceMB.toLocaleString();
    document.getElementById("lifetimeText").textContent = data.lifetimeEarnedMB.toLocaleString() + "MB earned total";
    document.getElementById("remainingText").textContent = data.canClaim1GB ? "1GB claim unlocked" : (1000 - data.balanceMB).toLocaleString() + "MB needed to claim";
    document.getElementById("balanceProgress").style.width = Math.min(100, data.balanceMB / 10) + "%";

    setBox("post", data.boxes.post, "posts");
    setBox("shorts", data.boxes.shorts, "Shorts");
    setBox("share", data.boxes.share, "links");

    document.getElementById("streakText").textContent = "Streak: " + data.streakDays + " / 7 days";
    document.getElementById("weeklyBtn").disabled = !data.weeklyAvailable;
    document.getElementById("weeklyBtn").textContent = data.weeklyAvailable ? "Claim 300MB" : "300MB";

    const claimButton = document.getElementById("claimDataBtn");
    claimButton.disabled = !data.canClaim1GB;
    const pending = data.claims.some(item => ["pending_api", "processing"].includes(item.status));
    document.getElementById("claimNote").textContent = pending
        ? "Your 1GB claim is saved and waiting for data API connection."
        : "Claim requests will be queued now. Actual data delivery starts after API integration.";

    const history = document.getElementById("claimHistory");
    if (!data.claims.length) {
        history.textContent = "You have no 1GB claims yet.";
    } else {
        history.innerHTML = data.claims.map(item => {
            const date = new Date(item.requestedAt || item.createdAt).toLocaleString();
            return '<div class="dr-history-item"><span>1GB Data Claim<br><small>' + date + '</small></span><span class="dr-status">' + item.status.replace("_", " ").toUpperCase() + '</span></div>';
        }).join("");
    }
}

let rewardsRefreshInProgress = false;

async function refreshRewardsSilently() {
    if (!token || rewardsRefreshInProgress || document.visibilityState === "hidden") return;
    rewardsRefreshInProgress = true;
    try {
        const result = await rewardRequest("status");
        renderRewards(result.rewards);
    } catch (error) {
        console.warn("DATA REWARDS AUTO REFRESH:", error.message);
    } finally {
        rewardsRefreshInProgress = false;
    }
}

async function loadRewards() {
    if (!token) {
        alert("Please log in again.");
        location.href = "/login.html";
        return;
    }
    try {
        const result = await rewardRequest("status");
        renderRewards(result.rewards);
    } catch (error) {
        alert(error.message);
    }
}

const rewardClaimsInFlight = new Set();

function lockClaimButton(button, key, busyText) {
    if (rewardClaimsInFlight.has(key)) return false;
    rewardClaimsInFlight.add(key);
    button.disabled = true;
    button.dataset.previousText = button.textContent;
    button.textContent = busyText;
    button.setAttribute("aria-busy", "true");
    return true;
}

function unlockClaimButton(button, key) {
    rewardClaimsInFlight.delete(key);
    button.disabled = false;
    button.textContent = button.dataset.previousText || button.textContent;
    button.removeAttribute("aria-busy");
}

document.querySelectorAll(".dr-claim-box").forEach(button => {
    button.addEventListener("click", async () => {
        const box = button.dataset.box;
        const key = "box:" + box;
        if (!lockClaimButton(button, key, "Claiming...")) return;

        try {
            const result = await rewardRequest("claim-box", { box });
            await loadRewards();
        } catch (error) {
            alert(error.message);
            await loadRewards();
        } finally {
            if (rewardClaimsInFlight.has(key)) unlockClaimButton(button, key);
        }
    });
});

document.getElementById("weeklyBtn").addEventListener("click", async () => {
    const button = document.getElementById("weeklyBtn");
    const key = "weekly";
    if (!lockClaimButton(button, key, "Claiming...")) return;

    try {
        const result = await rewardRequest("claim-weekly", {});
        await loadRewards();
        alert("You earned " + result.amountMB + "MB weekly bonus.");
    } catch (error) {
        alert(error.message);
        await loadRewards();
    } finally {
        if (rewardClaimsInFlight.has(key)) unlockClaimButton(button, key);
    }
});

document.getElementById("claimDataBtn").addEventListener("click", async () => {
    const button = document.getElementById("claimDataBtn");
    const key = "claim-1gb";
    if (rewardClaimsInFlight.has(key)) return;
    if (!confirm("Use 1,000MB from your rewards balance to request a 1GB data bundle?")) return;
    if (!lockClaimButton(button, key, "Submitting...")) return;

    try {
        const result = await rewardRequest("claim-1gb", {});
        await loadRewards();
        alert(result.message);
    } catch (error) {
        alert(error.message);
        await loadRewards();
    } finally {
        if (rewardClaimsInFlight.has(key)) unlockClaimButton(button, key);
    }
});

loadRewards();

// Keep wallet, reward boxes and claim status fresh while the page is open.
window.addEventListener("focus", refreshRewardsSilently);
document.addEventListener("visibilitychange", refreshRewardsSilently);
setInterval(refreshRewardsSilently, 30000);
