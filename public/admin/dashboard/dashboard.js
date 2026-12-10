(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const notice = document.getElementById("dashboardNotice");
  try {
    const results = await Promise.allSettled([
      api("/api/reports"),
      api("/api/shorts/admin/pending"),
      api("/api/verified-badge/admin/applications")
    ]);
    if (results[0].status === "fulfilled") {
      document.getElementById("reportCount").textContent = results[0].value.count ?? (results[0].value.reports || []).length;
    } else document.getElementById("reportCount").textContent = "—";
    if (results[1].status === "fulfilled") {
      document.getElementById("shortCount").textContent = (results[1].value.videos || []).length;
    } else document.getElementById("shortCount").textContent = "—";
    if (results[2].status === "fulfilled") {
      document.getElementById("verificationCount").textContent = (results[2].value.applications || []).length;
    } else document.getElementById("verificationCount").textContent = "—";
    if (results.some(x => x.status === "rejected")) notice.textContent = "Some totals could not be loaded. Check the relevant module for details.";
  } catch (error) {
    notice.textContent = error.message;
  }
})();