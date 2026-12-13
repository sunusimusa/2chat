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

function renderRewards(data) {
    document.getElementById("balanceMB").textContent = Number(data.balanceMB || 0).toLocaleString();
    document.getElementById("lifetimeText").textContent = Number(data.lifetimeEarnedMB || 0).toLocaleString() + "MB earned total";
    document.getElementById("remainingText").textContent = data.canClaim1GB
        ? "1GB claim unlocked"
        : Math.max(0, 1000 - Number(data.balanceMB || 0)).toLocaleString() + "MB needed to claim";
    document.getElementById("balanceProgress").style.width = Math.min(100, Number(data.balanceMB || 0) / 10) + "%";

    const claimButton = document.getElementById("claimDataBtn");
    claimButton.disabled = !data.canClaim1GB;
    const pending = (data.claims || []).some(item => ["pending_api", "processing"].includes(item.status));
    document.getElementById("claimNote").textContent = pending
        ? "Your 1GB claim is saved and waiting for data API connection."
        : "Existing data balance can be claimed at 1GB. Actual delivery starts after API integration.";

    const history = document.getElementById("claimHistory");
    if (!data.claims || !data.claims.length) {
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
