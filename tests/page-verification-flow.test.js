const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Page = require("../models/Page");
const User = require("../models/User");
const AdminAuditLog = require("../models/AdminAuditLog");
const controller = require("../controllers/pageController");

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

function query(value) {
    return {
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => value
    };
}

async function runVerificationFlow(t, finalStatus) {
    const originals = {
        findOneAndUpdate: Page.findOneAndUpdate,
        find: Page.find,
        findById: User.findById,
        auditCreate: AdminAuditLog.create
    };
    t.after(() => {
        Page.findOneAndUpdate = originals.findOneAndUpdate;
        Page.find = originals.find;
        User.findById = originals.findById;
        AdminAuditLog.create = originals.auditCreate;
    });

    const ownerId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const pageId = new mongoose.Types.ObjectId();
    const page = {
        _id: pageId,
        ownerId,
        name: "Community Page",
        username: "community.page",
        category: "Community",
        description: "Official community updates",
        website: "https://community.example",
        pageStatus: "active",
        verificationStatus: "not_applied",
        verificationReason: "",
        verificationLinks: [],
        verificationSubmittedAt: null,
        verificationReviewedBy: null,
        verificationReviewedAt: null,
        verificationReviewNote: "",
        followersCount: 12,
        createdAt: new Date()
    };
    const auditEntries = [];

    Page.findOneAndUpdate = async (filter, update) => {
        if (String(filter._id) !== String(pageId)) return null;
        if (filter.ownerId && String(filter.ownerId) !== String(ownerId)) return null;
        if (typeof filter.pageStatus === "string" && page.pageStatus !== filter.pageStatus) return null;
        if (filter.pageStatus && filter.pageStatus.$ne && page.pageStatus === filter.pageStatus.$ne) return null;
        if (filter.verificationStatus === "pending" && page.verificationStatus !== "pending") return null;
        if (filter.verificationStatus && filter.verificationStatus.$in &&
            !filter.verificationStatus.$in.includes(page.verificationStatus)) return null;
        Object.assign(page, update.$set);
        return { ...page };
    };
    Page.find = filter => {
        if (filter && filter.verificationStatus === "pending") {
            return query(page.verificationStatus === "pending" && page.pageStatus !== "deleted" ? [{ ...page, ownerId: { username: "owner", email: "owner@example.test" } }] : []);
        }
        if (filter && filter.ownerId) {
            return {
                sort() { return this; },
                lean: async () => page.pageStatus === "deleted" ? [] : [{ ...page }]
            };
        }
        throw new Error("Unexpected Page.find filter in integration test");
    };
    User.findById = () => ({
        select() { return this; },
        lean: async () => ({ pagesOwnedCount: 1 })
    });
    AdminAuditLog.create = async entry => { auditEntries.push(entry); return entry; };

    // 1. Owner submits the application.
    const submitted = responseRecorder();
    await controller.applyForPageVerification({
        params: { pageId: String(pageId) },
        user: { _id: ownerId },
        body: {
            reason: "This is the official page for our community and publishes verified announcements.",
            publicLinks: ["https://community.example/about"]
        }
    }, submitted);
    assert.equal(submitted.statusCode, 201);
    assert.equal(submitted.body.verificationStatus, "pending");
    assert.equal(page.verificationStatus, "pending");

    // 2. Admin queue must now contain this pending application.
    const queue = responseRecorder();
    await controller.listPageVerificationApplications({}, queue);
    assert.equal(queue.statusCode, 200);
    assert.equal(queue.body.applications.length, 1);
    assert.equal(String(queue.body.applications[0]._id), String(pageId));

    // 3. Admin approves or rejects the pending application.
    const reviewed = responseRecorder();
    await controller.reviewPageVerification({
        params: { pageId: String(pageId) },
        admin: { _id: adminId },
        body: {
            status: finalStatus,
            reviewNote: finalStatus === "approved"
                ? "The submitted public evidence supports this Page identity."
                : "The submitted evidence does not sufficiently establish Page identity."
        }
    }, reviewed);
    assert.equal(reviewed.statusCode, 200);
    assert.equal(reviewed.body.page.verificationStatus, finalStatus);
    assert.equal(String(page.verificationReviewedBy), String(adminId));
    assert.ok(page.verificationReviewedAt instanceof Date);

    // 4. Owner refreshes My Pages and sees the final status and review note.
    const ownerView = responseRecorder();
    await controller.listMyPages({ user: { _id: ownerId } }, ownerView);
    assert.equal(ownerView.statusCode, 200);
    assert.equal(ownerView.body.pages.length, 1);
    assert.equal(ownerView.body.pages[0].verificationStatus, finalStatus);
    assert.equal(ownerView.body.pages[0].verificationReviewNote, page.verificationReviewNote);
    assert.equal(ownerView.body.pages[0].id, String(pageId));

    // 5. Reviewed applications leave the pending queue and produce an audit entry.
    const refreshedQueue = responseRecorder();
    await controller.listPageVerificationApplications({}, refreshedQueue);
    assert.equal(refreshedQueue.body.applications.length, 0);
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].action, "page_verification_" + finalStatus);
    assert.equal(page.pageStatus, "active");
}

for (const status of ["approved", "rejected"]) {
    test("Page verification end-to-end controller flow: owner submit -> admin " + status + " -> owner sees status", async t => {
        await runVerificationFlow(t, status);
    });
}
