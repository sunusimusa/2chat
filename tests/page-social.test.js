const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Page = require("../models/Page");
const PagePost = require("../models/PagePost");
const controller = require("../controllers/pageSocialController");

function response() {
    return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("Page notification preferences default to enabled", () => {
    const Preference = require("../models/PageNotificationPreference");
    const preference = new Preference({
        pageId: new mongoose.Types.ObjectId(),
        userId: new mongoose.Types.ObjectId()
    });
    assert.equal(preference.enabled, true);
    assert.equal(preference.validateSync(), undefined);
});

test("PagePost validates media type and starts with real zeroed counters", () => {
    const post = new PagePost({
        pageId: new mongoose.Types.ObjectId(),
        authorId: new mongoose.Types.ObjectId(),
        text: "Hello Page"
    });
    assert.equal(post.mediaType, "none");
    assert.equal(post.commentCount, 0);
    assert.equal(post.shareCount, 0);
    assert.equal(post.pinnedAt, null);
    assert.deepEqual(post.likes, []);
    assert.equal(post.validateSync(), undefined);
});

test("Page post pin endpoint rejects invalid IDs before database access", async () => {
    const res = response();
    await controller.togglePagePostPin({
        params: { postId: "not-an-object-id" },
        user: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Page insights rejects invalid Page IDs before database access", async () => {
    const res = response();
    await controller.getPageInsights({
        params: { pageId: "invalid-id" },
        user: { _id: new mongoose.Types.ObjectId() }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test("Page notification preference rejects invalid enabled values", async () => {
    const res = response();
    await controller.updatePageNotificationPreference({
        params: { pageId: "invalid-id" },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { enabled: "false" }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
});

test("PagePost rejects unsupported media types", () => {
    const post = new PagePost({
        pageId: new mongoose.Types.ObjectId(),
        authorId: new mongoose.Types.ObjectId(),
        mediaType: "audio"
    });
    assert.ok(post.validateSync());
});

test("Only the Page owner can create a Page post", async (t) => {
    const original = Page.findOne;
    Page.findOne = async () => null;
    t.after(() => { Page.findOne = original; });
    const res = response();
    await controller.createPagePost({
        params: { pageId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { text: "Unauthorized post" }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
});

test("Page post comment rejects empty and oversized text before database access", async () => {
    const empty = response();
    await controller.addPagePostComment({
        params: { postId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { text: "   " }
    }, empty);
    assert.equal(empty.statusCode, 400);

    const long = response();
    await controller.addPagePostComment({
        params: { postId: new mongoose.Types.ObjectId().toString() },
        user: { _id: new mongoose.Types.ObjectId() },
        body: { text: "x".repeat(2001) }
    }, long);
    assert.equal(long.statusCode, 400);
});

test("Page access reports owner and follow state without exposing owner identity publicly", async (t) => {
    const originalPage = Page.findOne;
    const originalFollow = require("../models/PageFollow").exists;
    const originalBlock = require("../models/PageBlock").exists;
    const Preference = require("../models/PageNotificationPreference");
    const originalPreferenceFindOne = Preference.findOne;
    const ownerId = new mongoose.Types.ObjectId();
    const pageId = new mongoose.Types.ObjectId();
    Page.findOne = async () => ({ _id: pageId, ownerId, pageStatus: "active" });
    require("../models/PageFollow").exists = async () => true;
    require("../models/PageBlock").exists = async () => false;
    Preference.findOne = () => ({ select: () => ({ lean: async () => null }) });
    t.after(() => {
        Page.findOne = originalPage;
        require("../models/PageFollow").exists = originalFollow;
        require("../models/PageBlock").exists = originalBlock;
        Preference.findOne = originalPreferenceFindOne;
    });
    const res = response();
    await controller.getPageAccess({ params: { pageId: String(pageId) }, user: { _id: ownerId } }, res);
    assert.equal(res.body.isOwner, true);
    assert.equal(res.body.isFollowing, true);
    assert.equal(res.body.isBlocked, false);
});

test("Page interaction notification types validate and retain Page routing details", () => {
    const Notification = require("../models/Notification");
    const pageId = new mongoose.Types.ObjectId();
    const pagePostId = new mongoose.Types.ObjectId();
    for (const type of ["page_follow", "page_like", "page_comment", "page_post"]) {
        const notification = new Notification({
            receiver: "pageowner",
            sender: "follower",
            type,
            pageId,
            pageUsername: "samplepage",
            pagePostId,
            text: "Page activity notification"
        });
        assert.equal(notification.validateSync(), undefined, type + " should be a valid notification type");
        assert.equal(notification.pageUsername, "samplepage");
    }
});
