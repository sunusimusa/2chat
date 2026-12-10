const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const Page = require("../models/Page");
const User = require("../models/User");
const AdminAuditLog = require("../models/AdminAuditLog");
const pageRoutes = require("../routes/pageRoutes");

function chain(value) {
    return {
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        limit() { return this; },
        lean: async () => value
    };
}

function matches(page, filter) {
    if (filter._id && String(filter._id) !== String(page._id)) return false;
    if (filter.ownerId && String(filter.ownerId) !== String(page.ownerId)) return false;
    if (filter.pageStatus === "active" && page.pageStatus !== "active") return false;
    if (filter.pageStatus && filter.pageStatus.$ne && page.pageStatus === filter.pageStatus.$ne) return false;
    if (filter.verificationStatus && typeof filter.verificationStatus === "string" &&
        page.verificationStatus !== filter.verificationStatus) return false;
    if (filter.verificationStatus && filter.verificationStatus.$in &&
        !filter.verificationStatus.$in.includes(page.verificationStatus)) return false;
    return true;
}

async function startApi(t) {
    const original = {
        pageFindOneAndUpdate: Page.findOneAndUpdate,
        pageFindOne: Page.findOne,
        pageFind: Page.find,
        pageFindById: Page.findById,
        userFindById: User.findById,
        auditCreate: AdminAuditLog.create
    };
    t.after(() => {
        Page.findOneAndUpdate = original.pageFindOneAndUpdate;
        Page.findOne = original.pageFindOne;
        Page.find = original.pageFind;
        Page.findById = original.pageFindById;
        User.findById = original.userFindById;
        AdminAuditLog.create = original.auditCreate;
    });

    const ownerId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const pageId = new mongoose.Types.ObjectId();
    const owner = { _id: ownerId, username: "pageowner", email: "owner@example.test", role: "user", tokenVersion: 0 };
    const admin = { _id: adminId, username: "admin", email: "admin@example.test", role: "admin", tokenVersion: 0 };
    const page = {
        _id: pageId, ownerId, name: "Community Page", username: "community.page",
        category: "Community", description: "Official community updates",
        website: "https://community.example", avatar: "", cover: "",
        pageStatus: "active", verificationStatus: "not_applied",
        verificationReason: "", verificationLinks: [], verificationSubmittedAt: null,
        verificationReviewedBy: null, verificationReviewedAt: null,
        verificationReviewNote: "", followersCount: 5, createdAt: new Date()
    };
    const audit = [];

    User.findById = id => {
        const found = [owner, admin].find(user => String(user._id) === String(id));
        return { select() { return this; }, lean: async () => found || null, then(resolve, reject) { return Promise.resolve(found || null).then(resolve, reject); } };
    };
    Page.findOneAndUpdate = async (filter, update) => {
        if (!matches(page, filter)) return null;
        Object.assign(page, update.$set || {});
        return { ...page };
    };
    Page.findOne = filter => chain(matches(page, filter) ? { ...page } : null);
    Page.findById = id => chain(String(id) === String(pageId) ? { ...page } : null);
    Page.find = filter => {
        if (filter.ownerId) return {
            sort() { return this; },
            lean: async () => String(filter.ownerId) === String(ownerId) ? [{ ...page }] : []
        };
        if (filter.verificationStatus === "pending") {
            return chain(page.verificationStatus === "pending" && page.pageStatus !== "deleted" ? [{ ...page, ownerId: { username: owner.username, email: owner.email } }] : []);
        }
        throw new Error("Unexpected Page.find filter in HTTP integration test");
    };
    AdminAuditLog.create = async entry => { audit.push(entry); return entry; };

    process.env.JWT_SECRET = "pages-http-integration-test-secret";
    const ownerToken = jwt.sign({ id: String(ownerId), tokenVersion: 0 }, process.env.JWT_SECRET);
    const adminToken = jwt.sign({ id: String(adminId), tokenVersion: 0 }, process.env.JWT_SECRET);
    const app = express();
    app.use(express.json());
    app.use("/api/pages", pageRoutes);
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const base = "http://127.0.0.1:" + server.address().port;
    async function request(path, token, options = {}) {
        const response = await fetch(base + path, {
            ...options,
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(token ? { Authorization: "Bearer " + token } : {}),
                ...(options.headers || {})
            }
        });
        return { status: response.status, body: await response.json() };
    }
    return { page, pageId, ownerToken, adminToken, request, audit };
}

for (const outcome of ["approved", "rejected"]) {
    test("HTTP integration: authenticated owner submit -> Admin " + outcome + " -> owner refresh", async t => {
        const api = await startApi(t);
        const id = String(api.pageId);
        const reason = "This is the official Page for our community and publishes verified announcements.";

        // Owner must authenticate and can submit through the real Express router.
        const unauthenticated = await api.request("/api/pages/" + id + "/verification/apply", null, {
            method: "POST", body: JSON.stringify({ reason, publicLinks: [] })
        });
        assert.equal(unauthenticated.status, 401);

        const submitted = await api.request("/api/pages/" + id + "/verification/apply", api.ownerToken, {
            method: "POST", body: JSON.stringify({ reason, publicLinks: ["https://community.example/about"] })
        });
        assert.equal(submitted.status, 201);
        assert.equal(submitted.body.verificationStatus, "pending");

        // Pending queue is protected: non-admin owner must not access it.
        const forbiddenQueue = await api.request("/api/pages/admin/verification", api.ownerToken);
        assert.equal(forbiddenQueue.status, 403);

        const queue = await api.request("/api/pages/admin/verification", api.adminToken);
        assert.equal(queue.status, 200);
        assert.equal(queue.body.applications.length, 1);
        assert.equal(String(queue.body.applications[0]._id), id);

        const reviewed = await api.request("/api/pages/admin/verification/" + id, api.adminToken, {
            method: "PUT",
            body: JSON.stringify({
                status: outcome,
                reviewNote: outcome === "approved"
                    ? "Public evidence supports the identity of this Page."
                    : "The submitted evidence does not sufficiently establish identity."
            })
        });
        assert.equal(reviewed.status, 200);
        assert.equal(reviewed.body.page.verificationStatus, outcome);
        assert.equal(reviewed.body.page.pageStatus, "active");

        const ownerView = await api.request("/api/pages/mine", api.ownerToken);
        assert.equal(ownerView.status, 200);
        assert.equal(ownerView.body.pages.length, 1);
        assert.equal(ownerView.body.pages[0].verificationStatus, outcome);
        assert.match(ownerView.body.pages[0].verificationReviewNote, /evidence/);

        const refreshedQueue = await api.request("/api/pages/admin/verification", api.adminToken);
        assert.equal(refreshedQueue.body.applications.length, 0);
        assert.equal(api.audit.length, 1);
        assert.equal(api.audit[0].action, "page_verification_" + outcome);
    });
}
