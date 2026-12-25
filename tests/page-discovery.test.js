const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Page = require("../models/Page");
const PageFollow = require("../models/PageFollow");
const controller = require("../controllers/pageDiscoveryController");

function response() {
    return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("Page discovery returns active public Pages and current follow state", async (t) => {
    const originals = { find: Page.find, count: Page.countDocuments, follows: PageFollow.find };
    const pageId = new mongoose.Types.ObjectId();
    let capturedFilter;
    Page.find = filter => {
        capturedFilter = filter;
        return {
            select() { return this; },
            sort() { return this; },
            skip() { return this; },
            limit() { return this; },
            lean: async () => [{
                _id: pageId, name: "Example Page", username: "examplepage",
                category: "Business", description: "A public Page", followersCount: 14
            }]
        };
    };
    Page.countDocuments = async () => 1;
    PageFollow.find = () => ({
        select() { return this; },
        lean: async () => [{ pageId }]
    });
    t.after(() => {
        Page.find = originals.find;
        Page.countDocuments = originals.count;
        PageFollow.find = originals.follows;
    });

    const res = response();
    await controller.discoverPages({
        query: { q: "Example", category: "Business", page: "1", limit: "12" },
        user: { _id: new mongoose.Types.ObjectId() }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.pages.length, 1);
    assert.equal(res.body.pages[0].isFollowing, true);
    assert.equal(res.body.pages[0].followersCount, 14);
    assert.deepEqual(res.body.pagination, { page: 1, limit: 12, total: 1, pages: 1 });
    assert.equal(capturedFilter.pageStatus, "active");
    assert.ok(capturedFilter.$or);
});

test("Page discovery safely escapes search input and allows public browsing", async (t) => {
    const originals = { find: Page.find, count: Page.countDocuments };
    let capturedFilter;
    let capturedSkip;
    let capturedLimit;
    Page.find = filter => {
        capturedFilter = filter;
        return {
            select() { return this; }, sort() { return this; },
            skip(value) { capturedSkip = value; return this; }, limit(value) { capturedLimit = value; return this; },
            lean: async () => []
        };
    };
    Page.countDocuments = async () => 0;
    t.after(() => { Page.find = originals.find; Page.countDocuments = originals.count; });

    const res = response();
    await controller.discoverPages({ query: { q: ".*", page: "-5", limit: "999" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.pages.length, 0);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 30);
    assert.equal(capturedSkip, 0);
    assert.equal(capturedLimit, 30);
    assert.equal(capturedFilter.pageStatus, "active");
    assert.equal(capturedFilter.$or[0].name.source, "\\.\\*");
});
