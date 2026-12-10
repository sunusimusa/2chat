(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const rows = document.getElementById("auditRows");
  const notice = document.getElementById("auditNotice");
  const pageInfo = document.getElementById("pageInfo");
  let page = 1;
  let pages = 1;

  function cell(row, value) {
    const td = document.createElement("td");
    td.textContent = value == null || value === "" ? "—" : String(value);
    row.append(td);
  }

  async function load() {
    notice.textContent = "Loading audit records…";
    rows.replaceChildren();
    const params = new URLSearchParams({page:String(page),limit:"25"});
    const action = document.getElementById("actionFilter").value.trim();
    const targetType = document.getElementById("targetFilter").value;
    if (action) params.set("action", action);
    if (targetType) params.set("targetType", targetType);
    try {
      const data = await api("/api/admin-center/audit-logs?" + params.toString());
      const logs = Array.isArray(data.logs) ? data.logs : [];
      pages = Math.max(1, data.pagination?.pages || 1);
      logs.forEach(log => {
        const tr = document.createElement("tr");
        cell(tr, log.createdAt ? new Date(log.createdAt).toLocaleString() : "");
        cell(tr, log.actorId?.username || "Unknown admin");
        cell(tr, log.action);
        cell(tr, (log.targetType || "") + (log.targetId ? " · " + log.targetId : ""));
        cell(tr, log.summary);
        cell(tr, log.reason);
        rows.append(tr);
      });
      if (!logs.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6; td.className = "audit-empty";
        td.textContent = "No audit records match these filters.";
        tr.append(td); rows.append(tr);
      }
      notice.textContent = data.pagination?.total + " audit record(s)";
      pageInfo.textContent = "Page " + page + " of " + pages;
      document.getElementById("previousPage").disabled = page <= 1;
      document.getElementById("nextPage").disabled = page >= pages;
    } catch (error) {
      notice.textContent = error.message;
      pageInfo.textContent = "Page " + page;
    }
  }

  document.getElementById("applyFilters").addEventListener("click", () => { page=1; load(); });
  document.getElementById("previousPage").addEventListener("click", () => { if(page>1){page--;load();} });
  document.getElementById("nextPage").addEventListener("click", () => { if(page<pages){page++;load();} });
  await load();
})();