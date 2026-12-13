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
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(referral.link);
          messageNode.textContent = "Invite link copied. Share it with a friend.";
        } catch (error) {
          messageNode.textContent = "Copy is unavailable in this browser. Press and hold the link to copy it.";
        }
      }, { once: true });
    } catch (error) {
      linkNode.textContent = "Unable to load your invite link.";
      messageNode.textContent = error.message;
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