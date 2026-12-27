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
    assert.match(routes, /router\.use\(protect,\s*adminAuth\)/);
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


test("B2 migration preflight is exposed only through the protected Admin Center router", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    assert.match(routes, /router\\.use\\(protect,\\s*adminAuth\\)/);
    assert.match(routes, /b2-preflight.*getB2MigrationPreflight/);
    assert.match(controller, /exports\\.getB2MigrationPreflight\\s*=\\s*async/);
    assert.match(controller, /READ_ONLY_B2_PREFLIGHT/);
    assert.match(controller, /objectsUploaded:\\s*false/);
    assert.match(controller, /objectsDeleted:\\s*false/);
    assert.match(controller, /databaseModified:\\s*false/);
});

test("Cloudinary inventory is exposed only through the protected Admin Center router", () => {
    const routes = read("routes/adminCenterRoutes.js");
    const controller = read("controllers/adminCenterController.js");
    assert.match(routes, /router\.use\(protect,\s*adminAuth\)/);
    assert.match(routes, /router\.get\("\/media\/cloudinary-inventory",\s*controller\.getCloudinaryMediaInventory\)/);
    assert.match(controller, /exports\.getCloudinaryMediaInventory\s*=\s*async/);
    assert.match(controller, /maxTimeMS:\s*8000/);
    assert.match(controller, /mediaUrlsExposed:\s*false/);
    assert.match(controller, /databaseModified:\s*false/);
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
