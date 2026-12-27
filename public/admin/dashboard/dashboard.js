(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const notice = document.getElementById("dashboardNotice");
  const inventoryButton = document.getElementById("cloudinaryInventoryButton");
  const inventoryStatus = document.getElementById("cloudinaryInventoryStatus");
  const inventoryResult = document.getElementById("cloudinaryInventoryResult");

  inventoryButton.addEventListener("click", async () => {
    inventoryButton.disabled = true;
    inventoryStatus.textContent = "Counting legacy media…";
    inventoryResult.replaceChildren();
    try {
      const report = await api("/api/admin-center/media/cloudinary-inventory");
      if (!report || report.success !== true || !Array.isArray(report.results)) {
        throw new Error("The inventory response was incomplete.");
      }
      const total = document.createElement("p");
      total.className = "admin-stat";
      total.textContent = "Total legacy Cloudinary URLs: " + Number(report.totalCloudinaryUrls || 0).toLocaleString();
      inventoryResult.appendChild(total);

      const table = document.createElement("table");
      table.className = "admin-table";
      const head = document.createElement("thead");
      const headerRow = document.createElement("tr");
      ["Collection", "Field", "URLs"].forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        headerRow.appendChild(th);
      });
      head.appendChild(headerRow);
      table.appendChild(head);
      const body = document.createElement("tbody");
      report.results.forEach(item => {
        const row = document.createElement("tr");
        [item.collection, item.field, Number(item.urls || 0).toLocaleString()].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = String(value ?? "");
          row.appendChild(cell);
        });
        const actionCell = document.createElement("td");
        if (Number(item.urls || 0) > 0 && item.model) {
          const previewButton = document.createElement("button");
          previewButton.type = "button";
          previewButton.textContent = "Preview";
          previewButton.addEventListener("click", async () => {
            previewButton.disabled = true;
            inventoryStatus.textContent = "Loading read-only preview for " + item.collection + "." + item.field + "…";
            try {
              const query = new URLSearchParams({ model: item.model, field: item.field, limit: "5" });
              const preview = await api("/api/admin-center/media/cloudinary-preview?" + query.toString());
              if (!preview || preview.success !== true || preview.mode !== "READ_ONLY_MIGRATION_PREVIEW" || !Array.isArray(preview.candidates)) {
                throw new Error("The migration preview response was incomplete.");
              }
              const panel = document.createElement("section");
              panel.className = "admin-card";
              panel.style.marginTop = "12px";
              const heading = document.createElement("h3");
              heading.textContent = "Read-only preview: " + item.collection + "." + item.field;
              panel.appendChild(heading);
              const summary = document.createElement("p");
              summary.className = "admin-muted";
              summary.textContent = preview.returned + " candidate record(s), maximum 5. No media was uploaded or changed.";
              panel.appendChild(summary);
              const list = document.createElement("ul");
              preview.candidates.forEach(candidate => {
                const entry = document.createElement("li");
                entry.textContent = "Record " + candidate.id + " — " + candidate.matchingValues + " matching value(s)";
                list.appendChild(entry);
              });
              panel.appendChild(list);
              inventoryResult.querySelectorAll("[data-cloudinary-preview]").forEach(node => node.remove());
              panel.dataset.cloudinaryPreview = "true";
              inventoryResult.appendChild(panel);
              inventoryStatus.textContent = "Read-only preview completed. No media was changed.";
            } catch (error) {
              inventoryStatus.textContent = error.message || "Preview could not be completed.";
            } finally {
              previewButton.disabled = false;
            }
          });
          actionCell.appendChild(previewButton);
        } else {
          actionCell.textContent = "—";
        }
        row.appendChild(actionCell);
        body.appendChild(row);
      });
      const actionHeader = document.createElement("th");
      actionHeader.textContent = "Preview";
      headerRow.appendChild(actionHeader);
      table.appendChild(body);
      inventoryResult.appendChild(table);
      inventoryStatus.textContent = "Completed " + new Date(report.generatedAt).toLocaleString();
    } catch (error) {
      inventoryStatus.textContent = error.message || "Inventory could not be completed.";
    } finally {
      inventoryButton.disabled = false;
    }
  });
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