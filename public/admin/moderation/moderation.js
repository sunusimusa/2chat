(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const reportsRoot = document.getElementById("reportsList");
  const shortsRoot = document.getElementById("shortsList");
  const notice = document.getElementById("moderationNotice");
  let reports = [];

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const dateText = value => value ? new Date(value).toLocaleString() : "Unknown date";

  async function loadReports() {
    reportsRoot.textContent = "Loading reports…";
    try {
      const data = await api("/api/reports");
      reports = Array.isArray(data.reports) ? data.reports : [];
      renderReports();
    } catch (error) { reportsRoot.textContent = error.message; }
  }

  function renderReports() {
    const filter = document.getElementById("statusFilter").value;
    const rows = filter === "all" ? reports : reports.filter(r => r.status === filter);
    if (!rows.length) { reportsRoot.innerHTML = '<p class="empty-state">No reports found.</p>'; return; }
    reportsRoot.innerHTML = rows.map(r => {
      const locked = ["action_taken","dismissed"].includes(r.status);
      return '<article class="moderation-card" data-report-id="' + escapeHTML(r._id) + '">' +
        '<strong>' + escapeHTML(r.contentType) + ' · ' + escapeHTML(r.status) + '</strong>' +
        '<p><b>Reason:</b> ' + escapeHTML(r.reason) + '</p><p><b>Reported by:</b> ' + escapeHTML(r.reportedBy?.username || "Unknown") + '</p>' +
        '<p><b>Reported user:</b> ' + escapeHTML(r.reportedUser?.username || "Not specified") + '</p><p><b>Content ID:</b> ' + escapeHTML(r.contentId || "N/A") + '</p>' +
        '<p><b>Description:</b> ' + escapeHTML(r.description || "No description") + '</p><p class="admin-muted">Submitted: ' + escapeHTML(dateText(r.createdAt)) + '</p>' +
        '<p><b>Investigation checklist</b></p>' +
        '<label><input type="checkbox" class="review-check" value="content_verified"> Verified reported content/account</label>' +
        '<label><input type="checkbox" class="review-check" value="evidence_reviewed"> Reviewed available evidence</label>' +
        '<label><input type="checkbox" class="review-check" value="policy_matched"> Matched evidence to a 2Chat rule</label>' +
        '<label><input type="checkbox" class="review-check" value="risk_assessed"> Assessed immediate safety risks</label>' +
        '<label><input type="checkbox" class="review-check" value="proportional_action"> Selected a proportionate response</label>' +
        '<label><input type="checkbox" class="review-check" value="decision_reason_recorded"> Recorded a clear decision reason</label>' +
        '<select class="moderation-action" ' + (locked ? "disabled" : "") + '><option value="">Select decision</option><option value="mark_reviewed">Mark reviewed</option><option value="dismiss">Dismiss report</option><option value="warn_user">Issue user warning</option><option value="remove_content">Remove reported Post / Short</option><option value="suspend_temporary">Temporary suspension</option><option value="suspend_permanent">Permanent suspension</option></select>' +
        '<input class="suspension-days" type="number" min="1" max="365" placeholder="Suspension days (temporary only)" ' + (locked ? "disabled" : "") + '>' +
        '<textarea class="decision-note" rows="3" maxlength="1000" placeholder="Required reason (10–1000 characters)" ' + (locked ? "disabled" : "") + '></textarea>' +
        '<button class="admin-button save-decision" ' + (locked ? "disabled" : "") + '>Save decision</button>' +
        (locked ? '<p class="admin-muted">Resolved report — read only.</p>' : '') + '</article>';
    }).join("");
  }

  async function loadShorts() {
    shortsRoot.textContent = "Loading pending Shorts…";
    try {
      const data = await api("/api/shorts/admin/pending");
      const videos = Array.isArray(data.videos) ? data.videos : [];
      if (!videos.length) { shortsRoot.innerHTML = '<p class="empty-state">No pending Shorts.</p>'; return; }
      shortsRoot.innerHTML = '<div class="shorts-grid">' + videos.map(v =>
        '<article class="short-card" data-short-id="' + escapeHTML(v._id) + '"><b>' + escapeHTML(v.username || "Unknown creator") + '</b><p>' + escapeHTML(v.caption || "No caption") + '</p><p class="admin-muted">' + escapeHTML(v.category || "General") + ' · ' + escapeHTML(dateText(v.createdAt)) + '</p><video controls preload="metadata" src="' + escapeHTML(v.video || "") + '"></video><div class="short-actions"><button class="admin-button success-button" data-short-action="approve">Approve</button><button class="admin-button danger-button" data-short-action="remove">Remove</button></div></article>'
      ).join("") + '</div>';
    } catch (error) { shortsRoot.textContent = error.message; }
  }

  reportsRoot.addEventListener("click", async event => {
    const button = event.target.closest(".save-decision");
    if (!button) return;
    const card = button.closest("[data-report-id]");
    const action = card.querySelector(".moderation-action").value;
    const adminNote = card.querySelector(".decision-note").value.trim();
    const checklist = Array.from(card.querySelectorAll(".review-check:checked")).map(x => x.value);
    const suspensionDays = Number(card.querySelector(".suspension-days").value);
    if (!action) return alert("Select a moderation decision.");
    if (checklist.length !== 6) return alert("Complete all six investigation checks.");
    if (adminNote.length < 10) return alert("Decision reason must be at least 10 characters.");
    if (action === "suspend_temporary" && (!Number.isInteger(suspensionDays) || suspensionDays < 1 || suspensionDays > 365)) return alert("Temporary suspension must be between 1 and 365 days.");
    if (!confirm(action === "suspend_permanent" ? "Permanent suspension is a serious action. Confirm only after strong evidence and policy review." : "Save this moderation decision?")) return;
    button.disabled = true;
    try {
      const result = await api("/api/reports/" + encodeURIComponent(card.dataset.reportId), {method:"PUT",body:JSON.stringify({action,adminNote,checklist,suspensionDays})});
      notice.textContent = result.message || "Decision saved.";
      await loadReports();
    } catch (error) { notice.textContent = error.message; button.disabled = false; }
  });

  shortsRoot.addEventListener("click", async event => {
    const button = event.target.closest("[data-short-action]");
    if (!button) return;
    const card = button.closest("[data-short-id]");
    const action = button.dataset.shortAction;
    let reason = "";
    if (action === "remove") {
      reason = prompt("Enter the reason for removing this Short:");
      if (reason === null) return;
      reason = reason.trim();
      if (!reason || reason.length > 500) return alert("Reason must be between 1 and 500 characters.");
    } else if (!confirm("Approve this Short video?")) return;
    button.disabled = true;
    try {
      const result = await api("/api/shorts/admin/moderate/" + encodeURIComponent(card.dataset.shortId), {method:"PUT",body:JSON.stringify({action,reason})});
      notice.textContent = result.message || "Short moderation updated.";
      await loadShorts();
    } catch (error) { notice.textContent = error.message; button.disabled = false; }
  });

  document.getElementById("statusFilter").addEventListener("change", renderReports);
  document.getElementById("refreshReports").addEventListener("click", loadReports);
  document.getElementById("refreshShorts").addEventListener("click", loadShorts);
  await Promise.all([loadReports(),loadShorts()]);
})();