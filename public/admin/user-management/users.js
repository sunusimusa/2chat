(async function () {
  "use strict";
  if (!await window.TwoChatAdminAuth.requireAdmin()) return;
  const api = window.TwoChatAdminAuth.adminRequest;
  const rows = document.getElementById("usersRows");
  const notice = document.getElementById("usersNotice");
  let page = 1, pages = 1;

  function addCell(tr, value) {
    const td=document.createElement("td");
    td.textContent=value == null || value === "" ? "—" : String(value);
    tr.append(td);
  }

  async function load() {
    notice.textContent="Loading users…"; rows.replaceChildren();
    const params=new URLSearchParams({page:String(page),limit:"25"});
    const q=document.getElementById("userQuery").value.trim();
    if(q) params.set("q",q);
    try {
      const data=await api("/api/admin-center/users?"+params.toString());
      const users=Array.isArray(data.users)?data.users:[];
      pages=Math.max(1,data.pagination?.pages||1);
      users.forEach(user=>{
        const tr=document.createElement("tr");
        addCell(tr,[user.username,user.firstName,user.lastName].filter(Boolean).join(" · "));
        addCell(tr,user.role);
        addCell(tr,user.isSuspended ? "Suspended" : "Active");
        addCell(tr,user.verifiedBadgeStatus);
        addCell(tr,user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "");
        rows.append(tr);
      });
      if(!users.length){const tr=document.createElement("tr");addCell(tr,"No users found.");tr.firstChild.colSpan=5;rows.append(tr);}
      notice.textContent=(data.pagination?.total||0)+" account(s) found";
      document.getElementById("usersPageInfo").textContent="Page "+page+" of "+pages;
      document.getElementById("usersPrevious").disabled=page<=1;
      document.getElementById("usersNext").disabled=page>=pages;
    } catch(error){notice.textContent=error.message;}
  }

  document.getElementById("userSearch").addEventListener("submit",event=>{event.preventDefault();page=1;load();});
  document.getElementById("usersPrevious").addEventListener("click",()=>{if(page>1){page--;load();}});
  document.getElementById("usersNext").addEventListener("click",()=>{if(page<pages){page++;load();}});
  await load();
})();