"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const updates = [];
const fakeShortVideo = {
    findOneAndUpdate: async (...args) => {
        updates.push(args);
        return { _id: "short-1" };
    }
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === "../models/ShortVideo") return fakeShortVideo;
    return originalLoad.call(this, request, parent, isMain);
};
let scanVideo;
let saveResult;
try {
    ({ scanVideo, saveResult } = require("../workers/shortModerationWorker"));
} finally {
    Module._load = originalLoad;
}

test("B2 Shorts receive text screening without Cloudinary frame URLs", async () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = "test-key";
    let requestBody;
    global.fetch = async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return {
            ok: true,
            json: async () => ({
                results: [{ flagged: false, categories: {}, category_scores: {} }]
            })
        };
    };
    try {
        const scan = await scanVideo({
            videoStorage: "backblaze",
            video: "2chat/shorts/member/clip.mp4",
            caption: "A safe video",
            category: "general",
            hashtags: []
        });
        assert.equal(scan.frameCount, 0);
        assert.equal(requestBody.input.length, 1);
        assert.equal(requestBody.input[0].type, "text");
    } finally {
        global.fetch = originalFetch;
        if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
        else process.env.OPENAI_API_KEY = originalKey;
    }
});

test("B2 Shorts are not auto-approved when no video frames were inspected", async () => {
    updates.length = 0;
    await saveResult(
        { _id: "short-1" },
        new Date("2026-12-28T00:00:00.000Z"),
        { flagged: false, categories: {}, category_scores: {} },
        0
    );
    const update = updates[0][1];
    assert.equal(update.$set.moderationScanStatus, "completed");
    assert.equal(update.$set.moderationStatus, undefined);
    assert.equal(update.$set.moderationDetails.framesScanned, 0);
    assert.match(update.$set.moderationReason, /frames require admin review/i);
});

test("B2 Shorts with flagged caption content remain pending for admin review", async () => {
    updates.length = 0;
    await saveResult(
        { _id: "short-1" },
        new Date("2026-12-28T00:00:00.000Z"),
        { flagged: true, categories: { harassment: true }, category_scores: {} },
        0
    );
    assert.equal(updates[0][1].$set.moderationStatus, undefined);
    assert.deepEqual(updates[0][1].$set.moderationCategories, ["harassment"]);
});
