(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const notice = document.getElementById("dashboardNotice");
  const inventoryButton = document.getElementById("cloudinaryInventoryButton");
  const inventoryStatus = document.getElementById("cloudinaryInventoryStatus");
  const inventoryResult = document.getElementById("cloudinaryInventoryResult");

  const b2PreflightButton = document.getElementById("b2PreflightButton");
  const cloudinaryCanaryButton = document.getElementById("cloudinaryCanaryButton");

  const cloudinaryLedgerButton = document.getElementById("cloudinaryLedgerButton");
  cloudinaryLedgerButton.addEventListener("click", async () => {
    cloudinaryLedgerButton.disabled = true;
    inventoryStatus.textContent = "Reading migration ledger (read-only)…";
    try {
      const report = await api("/api/admin-center/media/cloudinary-ledger-status");
      if (!report || report.success !== true || report.mode !== "READ_ONLY_CLOUDINARY_MIGRATION_LEDGER" || !Array.isArray(report.recent) || !Array.isArray(report.counts)) {
        throw new Error("Migration ledger response was incomplete.");
      }
      const panel = document.createElement("section");
      panel.className = "admin-card";
      panel.style.marginTop = "12px";
      panel.dataset.cloudinaryLedger = "true";
      const heading = document.createElement("h3");
      heading.textContent = "Migration ledger status (read-only)";
      panel.appendChild(heading);
      report.counts.forEach(item => {
        const line = document.createElement("p");
        line.textContent = item.status + (item.lastErrorCode ? " · " + item.lastErrorCode : "") + ": " + item.count;
        panel.appendChild(line);
      });
      report.recent.forEach(item => {
        const line = document.createElement("p");
        line.textContent = item.model + "." + item.field + " · " + item.status + " · stage " + item.stage + " · attempts " + item.attempts + " · " + (item.lastErrorCode || "no error code");
        panel.appendChild(line);
      });
      const safety = document.createElement("p");
      safety.textContent = "Read-only. No source URLs, hashes, B2 keys, uploads, database updates, or deletions are exposed/performed.";
      panel.appendChild(safety);
      inventoryResult.querySelectorAll("[data-cloudinary-ledger]").forEach(node => node.remove());
      inventoryResult.appendChild(panel);
      inventoryStatus.textContent = "Migration ledger read successfully. No media was changed.";
    } catch (error) {
      inventoryStatus.textContent = error.message || "Migration ledger could not be read.";
    } finally {
      cloudinaryLedgerButton.disabled = false;
    }
  });


  cloudinaryCanaryButton.addEventListener("click", async () => {
    const approved = window.confirm(
      "This will migrate ONE legacy Message.voice file: download from Cloudinary, upload to Backblaze B2, verify size/content type/SHA-256, then update that one database field. The original Cloudinary file will NOT be deleted. Continue?"
    );
    if (!approved) return;
    cloudinaryCanaryButton.disabled = true;
    inventoryStatus.textContent = "Running one-file messages.voice canary migration…";
    try {
      const result = await api("/api/admin-center/media/cloudinary-migrate-batch", {
        method: "POST",
        body: JSON.stringify({
          confirmation: "MIGRATE_2CHAT_MEDIA_BATCH",
          model: "Message",
          field: "voice",
          limit: 1
        })
      });
      if (!result || result.success !== true || result.mode !== "BOUNDED_CLOUDINARY_B2_BATCH" || !Array.isArray(result.results)) {
        throw new Error(result && result.message ? result.message : "Canary migration response was incomplete. Check the migration ledger before retrying.");
      }
      const statuses = result.results.map(item => String(item.status || "unknown"));
      const panel = document.createElement("section");
      panel.className = "admin-card";
      panel.style.marginTop = "12px";
      panel.dataset.cloudinaryCanary = "true";
      const heading = document.createElement("h3");
      heading.textContent = "One-file migration result";
      panel.appendChild(heading);
      const summary = document.createElement("p");
      summary.textContent = "Processed: " + result.processed + " · Result: " + (statuses.join(", ") || "no candidate processed");
      panel.appendChild(summary);
      const safety = document.createElement("p");
      safety.textContent = "B2 verification is required before database update. Cloudinary originals are retained.";
      panel.appendChild(safety);
      inventoryResult.querySelectorAll("[data-cloudinary-canary]").forEach(node => node.remove());
      inventoryResult.appendChild(panel);
      inventoryStatus.textContent = statuses.includes("updated")
        ? "Canary succeeded: one Message.voice URL now points to its verified B2 copy. Original retained."
        : "Canary did not report a completed update (" + (statuses.join(", ") || "no candidates") + "). Inspect ledger before retrying.";
    } catch (error) {
      inventoryStatus.textContent = error.message || "Canary migration failed. Inspect the migration ledger before retrying.";
    } finally {
      cloudinaryCanaryButton.disabled = false;
    }
  });

  b2PreflightButton.addEventListener("click", async () => {
    b2PreflightButton.disabled = true;
    inventoryStatus.textContent = "Checking Backblaze B2 access…";
    try {
      const result = await api("/api/admin-center/media/b2-preflight");
      if (!result || result.success !== true || result.mode !== "READ_ONLY_B2_PREFLIGHT" || result.reachable !== true) {
        throw new Error(result && result.message ? result.message : "B2 connection could not be verified.");
      }
      const panel = document.createElement("section");
      panel.className = "admin-card";
      panel.style.marginTop = "12px";
      panel.dataset.b2Preflight = "true";
      const heading = document.createElement("h3");
      heading.textContent = "Backblaze B2 connection verified";
      panel.appendChild(heading);
      const details = document.createElement("p");
      details.className = "admin-muted";
      details.textContent = "Bucket: " + result.bucket + " · Region: " + result.region;
      panel.appendChild(details);
      const safety = document.createElement("p");
      safety.textContent = "Read-only check completed. No objects uploaded, deleted, or changed; database not modified.";
      panel.appendChild(safety);
      inventoryResult.querySelectorAll("[data-b2-preflight]").forEach(node => node.remove());
      inventoryResult.appendChild(panel);
      inventoryStatus.textContent = "B2 connection is reachable. No media was changed.";
    } catch (error) {
      inventoryStatus.textContent = error.message || "B2 connection check failed.";
    } finally {
      b2PreflightButton.disabled = false;
    }
  });


  inventoryButton.addEventListener("click", async () => {
    inventoryButton.disabled = true;
    inventoryStatus.textContent = "Counting legacy media…";
    inventoryResult.replaceChildren();
    try {
      const report = await api("/api/admin-center/media/cloudinary-inventory");
      if (!report || report.success !== true || !Array.isArray(report.results)) {
        throw new Error("The inventory response was incomplete.");
      }
      const summary = document.createElement("div");
      summary.className = "cloudinary-inventory-summary";
      const total = document.createElement("strong");
      total.textContent = Number(report.totalCloudinaryUrls || 0).toLocaleString();
      const totalLabel = document.createElement("span");
      totalLabel.textContent = "Legacy Cloudinary media URLs remaining";
      const scope = document.createElement("p");
      scope.className = "admin-muted";
      scope.textContent = report.results.length + " media fields checked across the supported collections. Zero-count fields are included."; 
      summary.append(totalLabel, total, scope);
      inventoryResult.appendChild(summary);

      const tableWrap = document.createElement("div");
      tableWrap.className = "admin-table-wrap cloudinary-table-wrap";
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
      tableWrap.appendChild(table);
      inventoryResult.appendChild(tableWrap);
      inventoryStatus.textContent = "Inventory completed " + new Date(report.generatedAt).toLocaleString() + ". Read-only: no files or database records were changed.";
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