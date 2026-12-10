(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const root = document.getElementById("verificationList");
  const notice = document.getElementById("verificationNotice");
  const node = (tag, text, cls) => { const e=document.createElement(tag); if(text!==undefined)e.textContent=text; if(cls)e.className=cls; return e; };

  async function load() {
    root.textContent = "Loading applications…";
    try {
      const data = await api("/api/verified-badge/admin/applications");
      root.replaceChildren();
      const apps = Array.isArray(data.applications) ? data.applications : [];
      if (!apps.length) { root.append(node("p","No pending personal verification applications.")); return; }
      apps.forEach(app => {
        const card = node("article",undefined,"verification-item");
        card.append(node("h2",app.fullName || "Applicant"));
        card.append(node("p","Username: " + (app.userId?.username || "Unknown") + " · Email: " + (app.userId?.email || "Not available")));
        card.append(node("p",app.reason || "No explanation provided."));
        (app.publicLinks || []).forEach(raw => {
          try {
            const url = new URL(raw);
            if (!["http:","https:"].includes(url.protocol)) return;
            const link = node("a",raw); link.href=url.href; link.target="_blank"; link.rel="noopener noreferrer"; card.append(link);
          } catch (_) {}
        });
        const note = node("textarea"); note.rows=2; note.maxLength=500; note.placeholder="Optional review note"; card.append(note);
        const actions = node("div",undefined,"verification-actions");
        const approve = node("button","Approve identity","admin-button");
        const reject = node("button","Reject application","admin-button reject");
        async function review(status) {
          approve.disabled=true; reject.disabled=true;
          try {
            await api("/api/verified-badge/admin/applications/" + encodeURIComponent(app._id), {method:"PATCH",body:JSON.stringify({status,reviewNote:note.value})});
            notice.textContent = "Application " + status + ".";
            card.remove();
            if (!root.querySelector(".verification-item")) root.append(node("p","No pending personal verification applications."));
          } catch (error) { notice.textContent=error.message; approve.disabled=false; reject.disabled=false; }
        }
        approve.addEventListener("click",()=>review("approved"));
        reject.addEventListener("click",()=>review("rejected"));
        actions.append(approve,reject); card.append(actions); root.append(card);
      });
    } catch (error) { root.textContent=error.message; }
  }
  await load();
})();