const test = require("node:test");
const assert = require("node:assert/strict");

const Page = require("../models/Page");
const PageBlock = require("../models/PageBlock");
const PageReport = require("../models/PageReport");
const User = require("../models/User");

test("Page starts active and unverified, with separate lifecycle fields", () => {
    const page = new Page({
        ownerId: new User()._id,
        name: "Example Page",
        username: "example.page",
        category: "Community"
    });

    assert.equal(page.pageStatus, "active");
    assert.equal(page.verificationStatus, "not_applied");
    assert.equal(page.followersCount, 0);
    assert.equal(page.validateSync(), undefined);
});

test("Page username is normalized and invalid handles fail validation", () => {
    const page = new Page({
        ownerId: new User()._id,
        name: "Example Page",
        username: "Bad Handle",
        category: "Community"
    });

    assert.ok(page.validateSync());
});

test("Page block is scoped to a Page and can be reversed", () => {
    const block = new PageBlock({
        pageId: new Page()._id,
        userId: new User()._id,
        blockedBy: new User()._id
    });

    assert.equal(block.isActive, true);
    assert.equal(block.unblockedAt, null);
    assert.equal(block.validateSync(), undefined);
});

test("Page reports start pending and support only defined report reasons", () => {
    const report = new PageReport({
        pageId: new Page()._id,
        reportedBy: new User()._id,
        reason: "scam_fraud"
    });

    assert.equal(report.status, "pending");
    assert.equal(report.isOpen, true);
    assert.equal(report.validateSync(), undefined);
});

test("Page reports reject unknown reasons", () => {
    const report = new PageReport({
        pageId: new Page()._id,
        reportedBy: new User()._id,
        reason: "bad_reason"
    });

    assert.ok(report.validateSync());
});

test("personal account blocking remains a separate User field", () => {
    assert.ok(User.schema.path("blockedUsers"));
    assert.equal(PageBlock.schema.path("userId").options.ref, "User");
});
