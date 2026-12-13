(function () {
  "use strict";

  // This page is intentionally a preview. It does not award points,
  // modify Wallet balances, or advertise cash withdrawals.
  let currentUser = null;
  try {
    currentUser = JSON.parse(localStorage.getItem("user") || "null");
  } catch (error) {
    console.warn("Could not read local user session:", error);
  }

  if (!localStorage.getItem("token") || !currentUser) {
    window.location.replace("/login.html");
    return;
  }

  document.documentElement.dataset.earnPreview = "true";

  const linkNode = document.getElementById("referralLink");
  const copyButton = document.getElementById("copyReferralBtn");
  const messageNode = document.getElementById("referralMessage");
  const referralList = document.getElementById("referralList");

  function renderReferralList(items) {
    referralList.replaceChildren();

    if (!Array.isArray(items) || items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "referral-empty";
      empty.textContent = "No invites yet. Share your link to invite your first friend.";
      referralList.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "referral-person";

      const avatar = document.createElement("span");
      avatar.className = "referral-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = String(item.username || "2").trim().charAt(0).toUpperCase() || "2";

      const details = document.createElement("div");
      details.className = "referral-person-details";

      const username = document.createElement("strong");
      username.textContent = String(item.username || "2Chat user");

      const joined = document.createElement("span");
      const joinedDate = item.joinedAt ? new Date(item.joinedAt) : null;
      joined.textContent = joinedDate && !Number.isNaN(joinedDate.getTime())
        ? "Joined " + new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(joinedDate)
        : "Join date unavailable";

      const status = document.createElement("span");
      const allowedStatuses = ["pending", "qualified", "rejected"];
      const safeStatus = allowedStatuses.includes(item.status) ? item.status : "unknown";
      status.className = "referral-status " + safeStatus;
      status.textContent = safeStatus === "unknown"
        ? "Status unavailable"
        : safeStatus.charAt(0).toUpperCase() + safeStatus.slice(1);

      details.append(username, joined);
      row.append(avatar, details, status);
      referralList.appendChild(row);
    });
  }

  async function loadReferralDetails() {
    try {
      const response = await fetch("/api/referrals/me", {
        headers: { "Authorization": "Bearer " + localStorage.getItem("token") }
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.referral) {
        throw new Error(data.message || "Referral details are unavailable.");
      }
      const referral = data.referral;
      linkNode.textContent = referral.link;
      copyButton.disabled = false;
      document.getElementById("referralTotal").textContent = referral.total;
      document.getElementById("referralPending").textContent = referral.pending;
      document.getElementById("referralQualified").textContent = referral.qualified;
      renderReferralList(referral.referrals);

      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(referral.link);
          messageNode.textContent = "Invite link copied. Share it with a friend.";
        } catch (error) {
          messageNode.textContent = "Copy is unavailable in this browser. Press and hold the link to copy it.";
        }
      });
    } catch (error) {
      linkNode.textContent = "Unable to load your invite link.";
      messageNode.textContent = error.message;
      referralList.replaceChildren();
      const empty = document.createElement("p");
      empty.className = "referral-empty";
      empty.textContent = "Invite activity could not be loaded. Please try again later.";
      referralList.appendChild(empty);
    }
  }

  // Branded claim feedback. Only the verified reward flow should emit
  // "claiming" or "verified"; this UI never grants points by itself.
  const claimLoader = document.getElementById("rewardClaimLoader");
  const claimMessage = document.getElementById("rewardClaimMessage");

  window.addEventListener("2chat:reward-claim-state", (event) => {
    const detail = event.detail || {};
    if (detail.state === "claiming") {
      claimMessage.textContent = detail.message || "2Chat na tabbatar da ladan ka…";
      claimLoader.hidden = false;
      claimLoader.classList.remove("claim-verified");
    } else if (detail.state === "verified") {
      claimMessage.textContent = detail.message || "An tabbatar da ladan ka.";
      claimLoader.hidden = false;
      claimLoader.classList.add("claim-verified");
    } else if (detail.state === "failed") {
      claimLoader.hidden = true;
    }
  });

  loadReferralDetails();
})();
