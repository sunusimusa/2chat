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

test("Page owner UI exposes Page creation and posts the validated fields to the create API", () => {
    const ui = read("public/js/pages-manage.js");
    const html = read("public/pages/manage.html");
    const routes = read("routes/pageRoutes.js");
    assert.ok(html.includes('id="createPageBtn"'));
    assert.ok(html.includes('id="createPageFormWrap"'));
    assert.ok(ui.includes('api("/api/pages",{method:"POST",body:JSON.stringify(payload)})'));
    assert.ok(ui.includes('name:controls.name.value.trim()'));
    assert.ok(ui.includes('username:controls.username.value.trim().toLowerCase()'));
    assert.ok(ui.includes('category:controls.category.value.trim()'));
    assert.ok(ui.includes('description:description.value.trim()'));
    assert.ok(ui.includes("updateCreateAvailability(ownedCount)"));\n    assert.ok(ui.includes('input.accept="image/jpeg,image/png,image/webp"'));\n    assert.ok(ui.includes("new FormData()"));\n    assert.ok(ui.includes('"/media/"+field'));\n    assert.ok(ui.includes("URL.revokeObjectURL"));\n    assert.ok(routes.includes('router.post("/:pageId/media/:field", protect, profileUpload.single("image"), validateProfileImage, controller.uploadPageImage)'));\n    assert.ok(read("controllers/pageController.js").includes("exports.uploadPageImage"));\n    assert.ok(read("controllers/pageController.js").includes('["avatar", "cover"]'));
    assert.ok(ui.includes("/api/pages/mine"));
    assert.ok(ui.includes("/verification/apply"));
    assert.ok(routes.includes('router.post("/", protect, createLimiter, controller.createPage)'));
    assert.ok(html.includes("/js/pages-manage.js"));
});
