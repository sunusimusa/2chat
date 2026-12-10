const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Page Management sends moderation payload as JSON, not a plain object", () => {
    const ui = read("public/admin/page-management/page-management.js");
    assert.ok(ui.includes("body: JSON.stringify({ action, reason: reason.trim() })"));
});

test("Page Management calls the protected Admin Page endpoints", () => {
    const ui = read("public/admin/page-management/page-management.js");
    const routes = read("routes/pageRoutes.js");
    assert.ok(ui.includes("/api/pages/admin/pages?"));
    assert.ok(ui.includes("/api/pages/admin/pages/"));
    assert.ok(ui.includes("/status"));
    assert.ok(routes.includes('router.get("/admin/pages", protect, adminAuth,'));
    assert.ok(routes.includes('router.put("/admin/pages/:pageId/status", protect, adminAuth,'));
});

test("Page Verification UI uses protected endpoints and JSON review payloads", () => {
    const ui = read("public/admin/page-verification/page-verification.js");
    const routes = read("routes/pageRoutes.js");
    assert.ok(ui.includes("/api/pages/admin/verification"));
    assert.ok(ui.includes("/api/pages/admin/verification/"));
    assert.ok(ui.includes("body: JSON.stringify({ status, reviewNote })"));
    assert.ok(routes.includes('router.get("/admin/verification", protect, adminAuth,'));
    assert.ok(routes.includes('router.put("/admin/verification/:pageId", protect, adminAuth,'));
});

test("Page owner verification form loads owned Pages and submits to owner-scoped API", () => {
    const ui = read("public/js/pages-manage.js");
    const html = read("public/pages/manage.html");
    const home = read("public/home.html");
    assert.ok(ui.includes("/api/pages/mine"));
    assert.ok(ui.includes("/verification/apply"));
    assert.ok(ui.includes("JSON.stringify({reason:reason.value.trim(),publicLinks})"));
    assert.ok(html.includes("/js/pages-manage.js"));
    assert.ok(home.includes("/pages/manage.html"));
});
