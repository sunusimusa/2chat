(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const rows = document.getElementById("pagesRows");
  const notice = document.getElementById("pagesNotice");
  let page = 1, pages = 1;

  function cell(tr, value) {
    const td = document.createElement("td");
    td.textContent = value == null || value === "" ? "—" : String(value);
    tr.append(td);
    return td;
  }

  async function setStatus(pageItem, action) {
    const verb = action === "suspend" ? "suspend" : "restore";
    const reason = window.prompt("Enter the reason for this action (at least 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) {
      window.alert("Please enter a reason of at least 10 characters.");
      return;
    }
    if (!window.confirm("Confirm you want to " + verb + " @" + pageItem.username + "?")) return;
    try {
      await api("/api/pages/admin/pages/" + encodeURIComponent(pageItem._id || pageItem.id) + "/status", {
        method: "PUT",
        body: JSON.stringify({ action, reason: reason.trim() })
      });
      notice.textContent = "Page status updated.";
      await load();
    } catch (error) {
      notice.textContent = error.message || "Could not update Page status.";
    }
  }

  async function load() {
    notice.textContent = "Loading Pages…";
    rows.replaceChildren();
    const params = new URLSearchParams({ page: String(page), limit: "25" });
    const query = document.getElementById("pageQuery").value.trim();
    const status = document.getElementById("pageStatus").value;
    if (query) params.set("q", query);
    if (status) params.set("status", status);
    try {
      const data = await api("/api/pages/admin/pages?" + params.toString());
      const items = Array.isArray(data.pages) ? data.pages : [];
      pages = Math.max(1, data.pagination && data.pagination.pages || 1);
      items.forEach(item => {
        const tr = document.createElement("tr");
        const pageCell = cell(tr, item.name + " · @" + item.username);
        pageCell.className = "page-name-cell";
        cell(tr, item.ownerId && item.ownerId.username || "Unknown owner");
        cell(tr, item.pageStatus);
        cell(tr, item.verificationStatus);
        cell(tr, Number(item.followersCount || 0).toLocaleString());
        cell(tr, item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "");
        const actionCell = document.createElement("td");
        if (item.pageStatus === "active" || item.pageStatus === "suspended") {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "admin-button";
          button.textContent = item.pageStatus === "active" ? "Suspend" : "Restore";
          button.addEventListener("click", () => setStatus(item, item.pageStatus === "active" ? "suspend" : "restore"));
          actionCell.append(button);
        } else {
          actionCell.textContent = "—";
        }
        tr.append(actionCell);
        rows.append(tr);
      });
      if (!items.length) {
        const tr = document.createElement("tr");
        const td = cell(tr, "No Pages found.");
        td.colSpan = 7;
        rows.append(tr);
      }
      notice.textContent = (data.pagination && data.pagination.total || 0) + " Page(s) found";
      document.getElementById("pagesPageInfo").textContent = "Page " + page + " of " + pages;
      document.getElementById("pagesPrevious").disabled = page <= 1;
      document.getElementById("pagesNext").disabled = page >= pages;
    } catch (error) {
      notice.textContent = error.message || "Could not load Pages.";
    }
  }

  document.getElementById("pageSearch").addEventListener("submit", event => {
    event.preventDefault();
    page = 1;
    load();
  });
  document.getElementById("pagesPrevious").addEventListener("click", () => {
    if (page > 1) { page--; load(); }
  });
  document.getElementById("pagesNext").addEventListener("click", () => {
    if (page < pages) { page++; load(); }
  });
  await load();
})();
