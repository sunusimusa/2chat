const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Page = require("../models/Page");
const PageReport = require("../models/PageReport");
const User = require("../models/User");
const controller = require("../controllers/pageController");

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test("restore action refuses to claim success when Page is not suspended", async (t) => {
    const originalFindOne = PageReport.findOne;
    const originalFindById = Page.findById;
    const originalFindOneAndUpdate = Page.findOneAndUpdate;
    let reportSaved = false;
    const report = {
        _id: new mongoose.Types.ObjectId(),
        pageId: new mongoose.Types.ObjectId(),
        status: "pending",
        isOpen: true,
        actionHistory: [],
        async save() { reportSaved = true; }
    };

    PageReport.findOne = async () => report;
    Page.findById = async () => ({ _id: report.pageId, pageStatus: "active", username: "example" });
    Page.findOneAndUpdate = async () => null;

    t.after(() => {
        PageReport.findOne = originalFindOne;
        Page.findById = originalFindById;
        Page.findOneAndUpdate = originalFindOneAndUpdate;
    });

    const res = responseRecorder();
    await controller.moderatePageReport({
        params: { reportId: new mongoose.Types.ObjectId().toString() },
        body: { action: "restore", reason: "A sufficiently detailed moderation reason." },
        admin: { _id: new mongoose.Types.ObjectId() }
    }, res);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.success, false);
    assert.equal(reportSaved, false);
});

test("moderation refuses reports for a deleted Page", async (t) => {
    const originalFindOne = PageReport.findOne;
    const originalFindById = Page.findById;
    const report = {
        _id: new mongoose.Types.ObjectId(),
        pageId: new mongoose.Types.ObjectId()
    };

    PageReport.findOne = async () => report;
    Page.findById = async () => ({ _id: report.pageId, pageStatus: "deleted" });

    t.after(() => {
        PageReport.findOne = originalFindOne;
        Page.findById = originalFindById;
    });

    const res = responseRecorder();
    await controller.moderatePageReport({
        params: { reportId: new mongoose.Types.ObjectId().toString() },
        body: { action: "suspend", reason: "A sufficiently detailed moderation reason." },
        admin: { _id: new mongoose.Types.ObjectId() }
    }, res);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.success, false);
});


test("Admin Page status endpoint rejects missing moderation reason", async () => {
    const res = responseRecorder();
    await controller.adminUpdatePageStatus({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        body: { action: "suspend", reason: "short" },
        admin: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Admin Page status endpoint rejects unsupported actions", async () => {
    const res = responseRecorder();
    await controller.adminUpdatePageStatus({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        body: { action: "delete", reason: "A sufficiently detailed moderation reason." },
        admin: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Page verification application rejects non-HTTP supporting links", async () => {
    const res = responseRecorder();
    await controller.applyForPageVerification({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        body: { reason: "This Page represents our official public organization.", publicLinks: ["javascript:alert(1)"] },
        user: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Page verification application requires a meaningful explanation", async () => {
    const res = responseRecorder();
    await controller.applyForPageVerification({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        body: { reason: "Too short", publicLinks: [] },
        user: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Page verification review rejects unsupported status and short review note", async () => {
    const pageId = new mongoose.Types.ObjectId().toString();
    const admin = { _id: new mongoose.Types.ObjectId() };
    const invalidStatus = responseRecorder();
    await controller.reviewPageVerification({
        params: { pageId }, body: { status: "suspended", reviewNote: "A detailed review explanation." }, admin
    }, invalidStatus);
    assert.equal(invalidStatus.statusCode, 400);

    const shortNote = responseRecorder();
    await controller.reviewPageVerification({
        params: { pageId }, body: { status: "rejected", reviewNote: "No" }, admin
    }, shortNote);
    assert.equal(shortNote.statusCode, 400);
});

test("Page owner can submit a valid verification application only for their active Page", async (t) => {
    const originalFindOneAndUpdate = Page.findOneAndUpdate;
    const pageId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    let capturedFilter;
    let capturedUpdate;
    Page.findOneAndUpdate = async (filter, update) => {
        capturedFilter = filter;
        capturedUpdate = update;
        return {
            _id: pageId,
            verificationStatus: "pending",
            verificationSubmittedAt: new Date()
        };
    };
    t.after(() => { Page.findOneAndUpdate = originalFindOneAndUpdate; });

    const res = responseRecorder();
    await controller.applyForPageVerification({
        params: { pageId: String(pageId) },
        user: { _id: ownerId },
        body: {
            reason: "This is the official Page for our registered community organization.",
            publicLinks: ["https://example.org/about"]
        }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.verificationStatus, "pending");
    assert.equal(String(capturedFilter.ownerId), String(ownerId));
    assert.equal(capturedFilter.pageStatus, "active");
    assert.deepEqual(capturedFilter.verificationStatus.$in, ["not_applied", "rejected"]);
    assert.equal(capturedUpdate.$set.verificationLinks[0], "https://example.org/about");
});

test("Public Page response does not expose private verification evidence or review notes", async (t) => {
    const originalFindOne = Page.findOne;
    const page = {
        _id: new mongoose.Types.ObjectId(),
        name: "Example Page",
        username: "examplepage",
        category: "Community",
        pageStatus: "active",
        verificationStatus: "pending",
        verificationReason: "Private application explanation",
        verificationLinks: ["https://private.example/evidence"],
        verificationReviewNote: "Private moderator note"
    };
    Page.findOne = () => ({ lean: async () => page });
    t.after(() => { Page.findOne = originalFindOne; });

    const res = responseRecorder();
    await controller.getPage({ params: { username: "examplepage" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.page.verificationStatus, "pending");
    assert.equal(res.body.page.verifiedBadgeActive, false, "a personal badge must not verify a Page");
    assert.equal(res.body.page.managedByVerifiedAccount, false);
    assert.equal("showVerifiedOwnerAssociation" in res.body.page, false, "owner preference must not be exposed publicly");
    assert.equal("verificationReason" in res.body.page, false);
    assert.equal("verificationLinks" in res.body.page, false);
    assert.equal("verificationReviewNote" in res.body.page, false);
});


test("public Page shows owner association only after explicit opt-in and an active personal badge", async (t) => {
    const originalFindOne = Page.findOne;
    const originalUserFindById = User.findById;
    const page = {
        _id: new mongoose.Types.ObjectId(),
        ownerId: new mongoose.Types.ObjectId(),
        name: "Verified Owner Page",
        username: "verifiedownerpage",
        category: "Business",
        pageStatus: "active",
        verificationStatus: "not_applied",
        showVerifiedOwnerAssociation: true
    };
    Page.findOne = () => ({ lean: async () => page });
    User.findById = () => ({
        select() { return this; },
        lean: async () => ({
            verifiedBadgeStatus: "approved",
            verifiedBadgeExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
            createdAt: new Date()
        })
    });
    t.after(() => {
        Page.findOne = originalFindOne;
        User.findById = originalUserFindById;
    });

    const res = responseRecorder();
    await controller.getPage({ params: { username: "verifiedownerpage" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.page.verifiedBadgeActive, false, "owner verification must not verify the Page");
    assert.equal(res.body.page.managedByVerifiedAccount, true);
    assert.equal("showVerifiedOwnerAssociation" in res.body.page, false);
});
