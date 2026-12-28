const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("all Admin Center JavaScript files parse", () => {
    const directory = path.join(root, "public", "admin");
    const files = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
        }
    };
    walk(directory);
    assert.ok(files.length > 0, "Admin Center JavaScript files should exist");
    for (const file of files) {
        const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
        assert.equal(result.status, 0, `${path.relative(root, file)}: ${result.stderr}`);
    }
});

test("Admin Center API requires authentication and admin authorization", () => {
    const routes = read("routes/adminCenterRoutes.js");
    assert.ok(routes.includes("router.use(protect, adminAuth);"));
    assert.match(read("middleware/adminAuth.js"), /user\.role\s*!==\s*"admin"/);
    assert.match(read("middleware/adminAuth.js"), /req\.admin\s*=\s*user/);
});

test("Admin Center API is mounted under the expected namespace", () => {
    assert.match(read("server.js"), /\/api\/admin-center/);
});

test("user listing only selects approved, non-secret fields", () => {
    const controller = read("controllers/adminCenterController.js");
    const selection = controller.match(/\.select\("([^"]+)"\)/);
    assert.ok(selection, "User query must use an explicit field allowlist");
    const fields = selection[1].split(/\s+/);
    for (const forbidden of ["password", "email", "phoneNumber", "fcmTokens", "recoveryKeyHash", "emailOtpHash"]) {
        assert.ok(!fields.includes(forbidden), `Sensitive field ${forbidden} must not be selected`);
    }
    for (const required of ["_id", "username", "role", "isSuspended"]) {
        assert.ok(fields.includes(required), `Expected safe field ${required}`);
    }
});

test("audit logging binds the actor to the authenticated admin", () => {
    const audit = read("utils/adminAudit.js");
    assert.match(audit, /req\.admin\._id/);
    assert.match(audit, /AdminAuditLog\.create/);
    assert.match(read("models/AdminAuditLog.js"), /actorId:.*ref: "User"/);
});

test("moderation and verification routes retain server-side admin guards", () => {
    const shorts = read("routes/shortVideoRoutes.js");
    assert.match(shorts, /\/admin\/moderate\/:id[\s\S]*?protect,\s*adminAuth/);
    assert.match(shorts, /\/admin\/pending[\s\S]*?protect,\s*adminAuth/);
    const verified = read("routes/verifiedBadgeRoutes.js");
    assert.match(verified, /\/admin\/applications[\s\S]*?protect,\s*adminAuth/);
});


test("Admin dashboard canary action is explicitly confirmed and restricted to one Message.voice value", () => {
    const html = read("public/admin/dashboard/index.html");
    const dashboard = read("public/admin/dashboard/dashboard.js");
    assert.ok(html.includes('id="cloudinaryCanaryButton"'));
    assert.ok(dashboard.includes("window.confirm("));
    assert.ok(dashboard.includes('confirmation: "MIGRATE_2CHAT_MEDIA_BATCH"'));
    assert.ok(dashboard.includes('model: "Message"'));
    assert.ok(dashboard.includes('field: "voice"'));
    assert.ok(dashboard.includes("limit: 1"));
    assert.ok(dashboard.includes("Cloudinary originals are retained."));
});

test("Admin dashboard runs B2 preflight through authenticated Admin Center API helper", () => {
    const html = read("public/admin/dashboard/index.html");
    const dashboard = read("public/admin/dashboard/dashboard.js");
    assert.ok(html.includes('id="b2PreflightButton"'));
    assert.ok(dashboard.includes("TwoChatAdminAuth.adminRequest"));
    assert.ok(dashboard.includes('api("/api/admin-center/media/b2-preflight")'));
    assert.ok(dashboard.includes("READ_ONLY_B2_PREFLIGHT"));
    assert.ok(dashboard.includes("No objects uploaded, deleted, or changed"));
});

test("Cloudinary inventory is exposed only through the protected Admin Center router", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    assert.match(routes, /router\.use\(protect,\s*adminAuth\)/);
    assert.match(routes, /router\.get\("\/media\/cloudinary-inventory",\s*controller\.getCloudinaryMediaInventory\)/);
    assert.match(controller, /exports\.getCloudinaryMediaInventory\s*=\s*async/);
    assert.match(controller, /maxTimeMS:\s*8000/);
    assert.match(controller, /mediaUrlsExposed:\s*false/);
    assert.ok(controller.includes("databaseModified: false"));
    assert.match(controller, /b2UploadsPerformed:\s*false/);
    assert.match(controller, /cloudinaryAssetsDeleted:\s*false/);
});


test("Admin dashboard exposes only authenticated read-only Cloudinary candidate previews", () => {
    const dashboard = read("public/admin/dashboard/dashboard.js");
    assert.match(dashboard, /TwoChatAdminAuth\.requireAdmin/);
    assert.match(dashboard, /TwoChatAdminAuth\.adminRequest/);
    assert.match(dashboard, /cloudinary-preview\?/);
    assert.match(dashboard, /READ_ONLY_MIGRATION_PREVIEW/);
    assert.match(dashboard, /limit:\s*"5"/);
    assert.match(dashboard, /No media was uploaded or changed/);
});

test("Cloudinary migration preview is bounded, allowlisted and read-only", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    assert.match(routes, /router\.use\(protect,\s*adminAuth\)/);
    assert.match(routes, /cloudinary-preview.*getCloudinaryMigrationPreview/);
    assert.match(controller, /exports\.getCloudinaryMigrationPreview\s*=\s*async/);
    assert.match(controller, /Math\.min\(requestedLimit, 10\)/);
    assert.match(controller, /maxTimeMS\(5000\)/);
    assert.match(controller, /mediaUrlsExposed:\s*false/);
    assert.match(controller, /databaseModified:\s*false/);
    assert.match(controller, /b2UploadsPerformed:\s*false/);
    assert.match(controller, /cloudinaryAssetsDeleted:\s*false/);
    assert.match(controller, /TARGETS\.find/);
});


test("Cloudinary migration batch endpoint is admin-only, disabled by default and hard-capped at five", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    assert.ok(routes.includes("router.use(protect, adminAuth)"));
    assert.ok(routes.includes('router.post("/media/cloudinary-migrate-batch", controller.runCloudinaryMigrationBatch)'));
    assert.ok(controller.includes("exports.runCloudinaryMigrationBatch = async"));
    assert.ok(controller.includes('ENABLE_CLOUDINARY_B2_MIGRATION !== "true"'));
    assert.ok(controller.includes("MIGRATE_2CHAT_MEDIA_BATCH"));
    assert.ok(controller.includes("/cloudinary\\.com/i"), "Batch candidate matcher must match ordinary Cloudinary hostnames");
    assert.ok(controller.includes("Math.min(requestedLimit, 5)"));
    assert.ok(controller.includes("stoppedOnFirstFailure: true"));
    assert.ok(controller.includes("b2HeadVerificationRequired: true"));
    assert.ok(controller.includes("cloudinaryAssetsDeleted: false"));
    assert.ok(controller.includes("/cloudinary\\.com/i"));
});


test("Cloudinary migration ledger diagnostics are admin-only, bounded and read-only", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    const html = read("public/admin/dashboard/index.html");
    const dashboard = read("public/admin/dashboard/dashboard.js");
    assert.ok(routes.includes("router.use(protect, adminAuth)"));
    assert.ok(routes.includes('cloudinary-ledger-status", controller.getCloudinaryMigrationLedgerStatus'));
    assert.ok(controller.includes("exports.getCloudinaryMigrationLedgerStatus = async"));
    assert.ok(controller.includes(".limit(20)"));
    assert.ok(controller.includes("sourceUrlsExposed: false"));
    assert.ok(controller.includes("sourceHashesExposed: false"));
    assert.ok(controller.includes("b2KeysExposed: false"));
    assert.ok(html.includes('id="cloudinaryLedgerButton"'));
    assert.ok(dashboard.includes("/api/admin-center/media/cloudinary-ledger-status"));
    assert.ok(dashboard.includes("READ_ONLY_CLOUDINARY_MIGRATION_LEDGER"));
});


test("Cloudinary media inventory dashboard is mobile-readable and explains complete migration scope", () => {
    const html = read("public/admin/dashboard/index.html");
    const dashboard = read("public/admin/dashboard/dashboard.js");
    const css = read("public/admin/shared/admin-layout.css");
    for (const scope of ["profiles", "posts", "private and group chats", "Pages", "Status updates", "Shorts"]) {
        assert.ok(html.includes(scope), `Dashboard should explain that inventory scope includes ${scope}`);
    }
    assert.match(html, /aria-label="Media migration tools"/);
    assert.match(html, /aria-live="polite"/);
    assert.match(dashboard, /cloudinary-inventory-summary/);
    assert.match(dashboard, /cloudinary-table-wrap/);
    assert.match(dashboard, /Zero-count fields are included/);
    assert.match(css, /\.dashboard-actions\{display:flex;flex-wrap:wrap/);
    assert.match(css, /@media\(max-width:600px\)/);
    assert.match(css, /overflow-x:auto/);
});
