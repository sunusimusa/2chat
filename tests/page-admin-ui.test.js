const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Page Management sends moderation payload as JSON, not a plain object", () => {
    const ui = read("public/admin/page-management/page-management.js");
    assert.match(ui, /body:\\s*JSON\\.stringify\\(\\{\\s*action,\\s*reason:\\s*reason\\.trim\\(\\)\\s*\\}\\)/);
});

test("Page Management calls the protected Admin Page endpoints", () => {
    const ui = read("public/admin/page-management/page-management.js");
    const routes = read("routes/pageRoutes.js");
    assert.match(ui, /\\/api\\/pages\\/admin\\/pages\\?/);
    assert.match(ui, /\\/api\\/pages\\/admin\\/pages\\/.*\\/status/);
    assert.match(routes, /router\\.get\\("\\/admin\\/pages",\\s*protect,\\s*adminAuth,/);
    assert.match(routes, /router\\.put\\("\\/admin\\/pages\\/:pageId\\/status",\\s*protect,\\s*adminAuth,/);
});
