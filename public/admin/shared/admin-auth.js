(function () {
  "use strict";

  const TOKEN_KEYS = ["token", "moderationToken"];
  const USER_KEYS = ["user", "moderationUser"];

  function getToken() {
    for (const key of TOKEN_KEYS) {
      const value = localStorage.getItem(key);
      if (value) return value;
    }
    return "";
  }

  function clearSession() {
    TOKEN_KEYS.forEach(key => localStorage.removeItem(key));
    USER_KEYS.forEach(key => localStorage.removeItem(key));
  }

  async function adminRequest(url, options = {}) {
    const token = getToken();
    if (!token) throw new Error("Admin session missing. Please log in again.");

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", "Bearer " + token);
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(url, { ...options, headers });
    let data = {};
    try { data = await response.json(); } catch (_) {}

    if (response.status === 401 || response.status === 403) {
      clearSession();
      const error = new Error(data.message || "Admin access denied. Please log in again.");
      error.auth = true;
      throw error;
    }
    if (!response.ok || data.success === false) {
      throw new Error(data.message || "The request could not be completed.");
    }
    return data;
  }

  async function requireAdmin() {
    if (!getToken()) {
      location.replace("/login.html");
      return false;
    }
    try {
      // This endpoint is protected by protect + a server-side admin-role check.
      await adminRequest("/api/verified-badge/admin/applications");
      return true;
    } catch (error) {
      clearSession();
      location.replace("/login.html");
      return false;
    }
  }

  window.TwoChatAdminAuth = {
    getToken,
    clearSession,
    adminRequest,
    requireAdmin,
    logout() {
      clearSession();
      location.replace("/login.html");
    }
  };
})();