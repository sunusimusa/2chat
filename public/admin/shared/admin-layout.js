(function () {
  "use strict";
  const links = [
    ["/admin/dashboard/index.html","Dashboard"],
    ["/admin/moderation/index.html","Moderation"],
    ["/admin/personal-verification/index.html","Personal Verification"],
    ["/admin/expert-verification/index.html","Expert Verification"],
    ["/admin/page-management/index.html","Page Management"],
    ["/admin/page-verification/index.html","Page Verification"],
    ["/admin/user-management/index.html","User Management"],
    ["/admin/audit-logs/index.html","Audit Logs"]
  ];
  const current = location.pathname;
  const nav = links.map(([href,label]) =>
    '<a href="' + href + '"' + (current === href ? ' class="active"' : '') + '>' + label + '</a>'
  ).join("");
  const root = document.getElementById("admin-shell");
  if (!root) return;
  root.className = "admin-shell";
  root.innerHTML =
    '<aside class="admin-sidebar"><div class="admin-brand">2<span>Chat</span> Admin</div><nav class="admin-nav" aria-label="Admin navigation">' + nav + '</nav></aside>' +
    '<section class="admin-main"><header class="admin-topbar"><strong>Administration Center</strong><button class="admin-logout" id="adminLogout" type="button">Log out</button></header>' +
    '<main class="admin-content" id="admin-content">' + root.innerHTML + '</main></section>';
  document.getElementById("adminLogout").addEventListener("click", () => window.TwoChatAdminAuth.logout());
})();