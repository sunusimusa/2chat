const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("new Shorts are automatically published after successful storage", () => {
    const source = read("controllers/shortVideoController.js");
    const start = source.indexOf("const short = await ShortVideo.create({");
    const end = source.indexOf("\n        });", start);
    const block = source.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.ok(source.indexOf("await uploadVideoToB2(") < start);
    assert.match(block, /moderationStatus:\s*"approved"/);
    assert.match(block, /moderationScanStatus:\s*"skipped"/);
    assert.match(block, /action:\s*"approved"/);
});

test("ShortVideo schema supports an explicitly skipped AI scan", () => {
    assert.match(read("models/ShortVideo.js"), /"completed",\s*"failed",\s*"skipped"/);
});

test("upload success redirects with the newly created video ID", () => {
    const source = read("public/js/upload-short.js");
    assert.match(source, /data\.video\s*&&\s*data\.video\._id/);
    assert.match(source, /\/shorts\.html\?video=/);
});

test("Shorts moves the requested video to position one after engagement sorting", () => {
    const source = read("public/js/shorts.js");
    const sortAt = source.indexOf("videos.sort((a,b)=>");
    const promoteAt = source.indexOf("const focusedIndex = videos.findIndex(");
    const renderAt = source.indexOf("videos.forEach(video => {", promoteAt);
    assert.ok(sortAt >= 0 && promoteAt > sortAt && renderAt > promoteAt);
    assert.match(source.slice(promoteAt, renderAt), /videos\.unshift\(focusedVideo\)/);
});
