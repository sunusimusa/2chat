const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Page = require("../models/Page");
const controller = require("../controllers/pageController");

function recorder() {
    return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("Page owner can update editable profile fields without changing protected fields", async (t) => {
    const original = Page.findOneAndUpdate;
    const ownerId = new mongoose.Types.ObjectId();
    const pageId = new mongoose.Types.ObjectId();
    let filter, update;
    const updated = {
        _id: pageId, name: "New Name", username: "newname", category: "Business",
        contactEmail: "hello@example.com", phone: "+2348000000000",
        socialLinks: { instagram: "https://instagram.com/example" }, actionButton: "email",
        pageStatus: "active", verificationStatus: "approved", followersCount: 17
    };
    Page.findOneAndUpdate = async (f, u) => { filter = f; update = u; return updated; };
    t.after(() => { Page.findOneAndUpdate = original; });

    const res = recorder();
    await controller.updatePage({
        params: { pageId: String(pageId) }, user: { _id: ownerId },
        body: {
            name: "New Name", username: "NewName", category: "Business",
            contactEmail: "HELLO@example.com", phone: "+2348000000000",
            socialLinks: { instagram: "https://instagram.com/example" }, actionButton: "email"
        }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(String(filter.ownerId), String(ownerId));
    assert.equal(filter.pageStatus, "active");
    assert.equal(update.$set.username, "newname");
    assert.equal(update.$set.contactEmail, "hello@example.com");
    assert.equal("followersCount" in update.$set, false);
    assert.equal("verificationStatus" in update.$set, false);
    assert.equal(res.body.page.followersCount, 17);
});

test("Page owner update rejects protected and unknown fields", async () => {
    const res = recorder();
    await controller.updatePage({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { followersCount: 999999 }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Unsupported Page fields/);
});

test("Page owner update validates username and public URLs", async () => {
    const badHandle = recorder();
    await controller.updatePage({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { username: "admin" }
    }, badHandle);
    assert.equal(badHandle.statusCode, 400);

    const badLink = recorder();
    await controller.updatePage({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { socialLinks: { instagram: "javascript:alert(1)" } }
    }, badLink);
    assert.equal(badLink.statusCode, 400);
});

test("Page owner update maps duplicate username index conflict to HTTP 409", async (t) => {
    const original = Page.findOneAndUpdate;
    Page.findOneAndUpdate = async () => {
        const error = new Error("duplicate username");
        error.code = 11000;
        error.keyPattern = { username: 1 };
        throw error;
    };
    t.after(() => { Page.findOneAndUpdate = original; });
    const res = recorder();
    await controller.updatePage({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { username: "takenname" }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "PAGE_USERNAME_TAKEN");
});
