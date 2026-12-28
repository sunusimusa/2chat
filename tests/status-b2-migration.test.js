"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { migrateStatusMediaRecord } = require("../services/statusB2Migration");

function pngDataUri() {
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    return "data:image/png;base64," + bytes.toString("base64");
}

test("legacy Status base64 media is uploaded to B2 and atomically replaced", async () => {
    let uploadArgs;
    let updateArgs;
    const result = await migrateStatusMediaRecord({
        _id: "507f1f77bcf86cd799439011",
        mediaType: "image",
        media: pngDataUri()
    }, {
        makeKey: (folder, name) => folder + "/" + name,
        upload: async (...args) => { uploadArgs = args; return "b2://" + args[2]; },
        update: async (...args) => { updateArgs = args; return { modifiedCount: 1 }; },
        remove: async () => { throw new Error("Unexpected delete"); }
    });
    assert.deepEqual(result, { status: "migrated" });
    assert.equal(uploadArgs[1], "image/png");
    assert.equal(uploadArgs[2], "2chat/statuses/legacy/507f1f77bcf86cd799439011/status.png");
    assert.equal(updateArgs[0].media.startsWith("data:image/png;base64,"), true);
    assert.equal(updateArgs[1].$set.media, "b2://" + uploadArgs[2]);
});

test("legacy Status migration rejects malformed data before uploading", async () => {
    let uploadCalled = false;
    const result = await migrateStatusMediaRecord({
        _id: "507f1f77bcf86cd799439011",
        mediaType: "image",
        media: "data:image/png;base64,AA=="
    }, {
        upload: async () => { uploadCalled = true; },
        makeKey: () => "2chat/statuses/legacy/bad.png",
        update: async () => ({ modifiedCount: 1 }),
        remove: async () => {}
    });
    assert.deepEqual(result, { status: "invalid" });
    assert.equal(uploadCalled, false);
});

test("legacy Status migration removes an uploaded object if compare-and-set loses a race", async () => {
    const removed = [];
    const result = await migrateStatusMediaRecord({
        _id: "507f1f77bcf86cd799439011",
        mediaType: "image",
        media: pngDataUri()
    }, {
        makeKey: () => "2chat/statuses/legacy/status.png",
        upload: async () => "b2://2chat/statuses/legacy/status.png",
        update: async () => ({ modifiedCount: 0 }),
        remove: async key => { removed.push(key); }
    });
    assert.deepEqual(result, { status: "conflict" });
    assert.deepEqual(removed, ["2chat/statuses/legacy/status.png"]);
});

test("non-data Status media is skipped without touching B2", async () => {
    let uploadCalled = false;
    const result = await migrateStatusMediaRecord({
        _id: "507f1f77bcf86cd799439011",
        mediaType: "image",
        media: "b2://2chat/statuses/already-migrated.png"
    }, { upload: async () => { uploadCalled = true; } });
    assert.deepEqual(result, { status: "skipped" });
    assert.equal(uploadCalled, false);
});
