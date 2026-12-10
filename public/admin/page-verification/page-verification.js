(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const root = document.getElementById("pageVerificationList");
  const notice = document.getElementById("verificationNotice");

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  async function load() {
    root.textContent = "Loading applications…";
    notice.textContent = "";
    try {
      const data = await api("/api/pages/admin/verification");
      const applications = Array.isArray(data.applications) ? data.applications : [];
      root.replaceChildren();
      if (!applications.length) {
        root.append(node("p", "No pending Page verification applications."));
        notice.textContent = "0 pending applications";
        return;
      }
      applications.forEach(application => {
        const card = node("article", undefined, "page-verification-item");
        card.append(node("h2", application.name + " · @" + application.username));
        card.append(node("p", "Owner: " + (application.ownerId?.username || "Unknown") + " · " + (application.ownerId?.email || "Email unavailable")));
        card.append(node("p", "Category: " + (application.category || "Not provided")));
        if (application.website) {
          try {
            const website = new URL(application.website);
            if (["http:", "https:"].includes(website.protocol)) {
              const link = node("a", "Website: " + website.href);
              link.href = website.href; link.target = "_blank"; link.rel = "noopener noreferrer";
              card.append(link);
            }
          } catch (_) {}
        }
        card.append(node("p", application.description || "No Page description."));
        card.append(node("p", "Application reason: " + (application.verificationReason || "Not provided.")));
        (application.verificationLinks || []).forEach(raw => {
          try {
            const url = new URL(raw);
            if (!["http:", "https:"].includes(url.protocol)) return;
            const link = node("a", "Supporting link: " + url.href);
            link.href = url.href; link.target = "_blank"; link.rel = "noopener noreferrer";
            card.append(link);
          } catch (_) {}
        });
        const submitted = application.verificationSubmittedAt ? new Date(application.verificationSubmittedAt).toLocaleString() : "Unknown";
        card.append(node("p", "Submitted: " + submitted));
        const note = node("textarea");
        note.rows = 2; note.maxLength = 500; note.placeholder = "Required review explanation (at least 10 characters)";
        card.append(note);
        const actions = node("div", undefined, "page-verification-actions");
        const approve = node("button", "Approve Page", "admin-button");
        const reject = node("button", "Reject application", "admin-button reject");
        async function review(status) {
          const reviewNote = note.value.trim();
          if (reviewNote.length < 10) {
            notice.textContent = "Enter a review explanation of at least 10 characters.";
            note.focus();
            return;
          }
          if (!window.confirm("Confirm " + status + " for @" + application.username + "?")) return;
          approve.disabled = true; reject.disabled = true;
          try {
            await api("/api/pages/admin/verification/" + encodeURIComponent(application._id), {
              method: "PUT",
              body: JSON.stringify({ status, reviewNote })
            });
            card.remove();
            notice.textContent = "Application " + status + ".";
            if (!root.querySelector(".page-verification-item")) {
              root.append(node("p", "No pending Page verification applications."));
            }
          } catch (error) {
            notice.textContent = error.message || "Could not review application.";
            approve.disabled = false; reject.disabled = false;
          }
        }
        approve.addEventListener("click", () => review("approved"));
        reject.addEventListener("click", () => review("rejected"));
        actions.append(approve, reject); card.append(actions); root.append(card);
      });
      notice.textContent = applications.length + " pending application(s)";
    } catch (error) {
      root.textContent = error.message || "Could not load Page verification applications.";
    }
  }
  await load();
})();
