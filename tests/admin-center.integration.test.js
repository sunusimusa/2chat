const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const ShortVideo = require("../models/ShortVideo");
const AdminAuditLog = require("../models/AdminAuditLog");
const adminCenterRoutes = require("../routes/adminCenterRoutes");
const shortRoutes = require("../routes/shortVideoRoutes");

const JWT_SECRET = "admin-center-integration-test-secret";
process.env.JWT_SECRET = JWT_SECRET;

async function withServer(t, run) {
    const originals = {
        findById: User.findById,
        shortFindById: ShortVideo.findById,
        auditCreate: AdminAuditLog.create,
        auditFind: AdminAuditLog.find,
        auditCount: AdminAuditLog.countDocuments
    };
    const users = {
        "admin-test-id": { _id: "admin-test-id", role: "admin", isSuspended: false, tokenVersion: 0 },
        "member-test-id": { _id: "member-test-id", role: "user", isSuspended: false, tokenVersion: 0 }
    };
    User.findById = (id) => ({ select: async () => users[String(id)] || null });

    const app = express();
    app.use(express.json());
    app.use("/api/admin-center", adminCenterRoutes);
    app.use("/api/shorts", shortRoutes);
    const server = await new Promise(resolve => {
        const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    });
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        User.findById = originals.findById;
        ShortVideo.findById = originals.shortFindById;
        AdminAuditLog.create = originals.auditCreate;
        AdminAuditLog.find = originals.auditFind;
        AdminAuditLog.countDocuments = originals.auditCount;
        delete process.env.JWT_SECRET;
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const token = id => jwt.sign({ id, tokenVersion: 0 }, JWT_SECRET);
    return { base, token };
}

test("Admin Center rejects anonymous and non-admin sessions, permits admin", async t => {
    const { base, token } = await withServer(t);
    const anonymous = await fetch(base + "/api/admin-center/session");
    assert.equal(anonymous.status, 401);

    const member = await fetch(base + "/api/admin-center/session", {
        headers: { Authorization: "Bearer " + token("member-test-id") }
    });
    assert.equal(member.status, 403);

    const admin = await fetch(base + "/api/admin-center/session", {
        headers: { Authorization: "Bearer " + token("admin-test-id") }
    });
    assert.equal(admin.status, 200);
    assert.deepEqual(await admin.json(), {
        success: true,
        admin: { id: "admin-test-id", role: "admin" }
    });
});

test("Audit Logs endpoint is admin-only and returns paginated log records", async t => {
    const { base, token } = await withServer(t);
    const expectedLogs = [{ _id: "audit-1", action: "short_remove", targetType: "short" }];
    let query = {
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => expectedLogs
    };
    AdminAuditLog.find = () => query;
    AdminAuditLog.countDocuments = async () => 1;

    const member = await fetch(base + "/api/admin-center/audit-logs", {
        headers: { Authorization: "Bearer " + token("member-test-id") }
    });
    assert.equal(member.status, 403);

    const admin = await fetch(base + "/api/admin-center/audit-logs?page=1&limit=10", {
        headers: { Authorization: "Bearer " + token("admin-test-id") }
    });
    assert.equal(admin.status, 200);
    const body = await admin.json();
    assert.equal(body.success, true);
    assert.deepEqual(body.logs, expectedLogs);
    assert.deepEqual(body.pagination, { page: 1, limit: 10, total: 1, pages: 1 });
});

test("Short moderation rejects non-admin and records an admin decision plus audit log", async t => {
    const { base, token } = await withServer(t);
    let saved = false;
    let auditEntry = null;
    const video = {
        _id: "0123456789abcdef01234567",
        moderationStatus: "pending",
        moderationHistory: [],
        async save() { saved = true; }
    };
    ShortVideo.findById = async id => id === video._id ? video : null;
    AdminAuditLog.create = async entry => { auditEntry = entry; return entry; };

    const url = base + "/api/shorts/admin/moderate/" + video._id;
    const member = await fetch(url, {
        method: "PUT",
        headers: {
            Authorization: "Bearer " + token("member-test-id"),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ action: "approve" })
    });
    assert.equal(member.status, 403);
    assert.equal(saved, false);

    const admin = await fetch(url, {
        method: "PUT",
        headers: {
            Authorization: "Bearer " + token("admin-test-id"),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ action: "approve" })
    });
    assert.equal(admin.status, 200);
    const body = await admin.json();
    assert.equal(body.success, true);
    assert.equal(video.moderationStatus, "approved");
    assert.equal(video.reviewedBy, "admin-test-id");
    assert.equal(video.moderationHistory.length, 1);
    assert.equal(saved, true);
    assert.equal(auditEntry.actorId, "admin-test-id");
    assert.equal(auditEntry.action, "short_approve");
    assert.equal(auditEntry.targetId, video._id);
});

test("Short moderation validates actions and requires a reason to remove", async t => {
    const { base, token } = await withServer(t);
    const videoId = "0123456789abcdef01234567";
    ShortVideo.findById = async () => ({
        _id: videoId,
        moderationStatus: "pending",
        moderationHistory: [],
        async save() {}
    });
    const headers = {
        Authorization: "Bearer " + token("admin-test-id"),
        "Content-Type": "application/json"
    };
    const invalid = await fetch(base + "/api/shorts/admin/moderate/" + videoId, {
        method: "PUT", headers, body: JSON.stringify({ action: "delete" })
    });
    assert.equal(invalid.status, 400);

    const noReason = await fetch(base + "/api/shorts/admin/moderate/" + videoId, {
        method: "PUT", headers, body: JSON.stringify({ action: "remove", reason: " " })
    });
    assert.equal(noReason.status, 400);
});
