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
})();