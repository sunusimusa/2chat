const test = require("node:test");
const assert = require("node:assert/strict");
const { validateImageUpload, validateVoiceUpload, validatePostMediaUpload } = require("../middleware/validateMediaUpload");

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; }
    };
}

async function run(middleware, file) {
    const req = { file };
    const res = responseRecorder();
    let nextCalled = false;
    await middleware(req, res, () => { nextCalled = true; });
    return { req, res, nextCalled };
}

test("image upload accepts a genuine JPEG whose declared MIME matches its signature", async () => {
    const result = await run(validateImageUpload, {
        mimetype: "image/jpeg",
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00])
    });
    assert.equal(result.nextCalled, true);
    assert.equal(result.req.validatedMedia.mime, "image/jpeg");
});

test("image upload rejects a non-image payload disguised as JPEG", async () => {
    const result = await run(validateImageUpload, {
        mimetype: "image/jpeg",
        buffer: Buffer.from("this is not an image")
    });
    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 400);
    assert.equal(result.res.body.success, false);
});

test("image upload rejects a genuine image with a mismatched declared MIME", async () => {
    const result = await run(validateImageUpload, {
        mimetype: "image/png",
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00])
    });
    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 400);
});

test("voice upload rejects empty and unsupported files", async () => {
    const empty = await run(validateVoiceUpload, {
        mimetype: "audio/webm",
        buffer: Buffer.alloc(0)
    });
    const unsupported = await run(validateVoiceUpload, {
        mimetype: "audio/webm",
        buffer: Buffer.from("not an audio recording")
    });
    assert.equal(empty.res.statusCode, 400);
    assert.equal(unsupported.res.statusCode, 400);
});

test("post media accepts text-only posts without requiring an upload", async () => {
    const result = await run(validatePostMediaUpload, undefined);
    assert.equal(result.nextCalled, true);
    assert.equal(result.res.statusCode, 200);
});

test("post media rejects a non-media payload disguised as a video", async () => {
    const result = await run(validatePostMediaUpload, {
        mimetype: "video/mp4",
        buffer: Buffer.from("not a video")
    });
    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 400);
});

test("post media accepts a genuine image with matching MIME", async () => {
    const result = await run(validatePostMediaUpload, {
        mimetype: "image/jpeg",
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00])
    });
    assert.equal(result.nextCalled, true);
    assert.equal(result.req.validatedMedia.kind, "post");
});

test("voice upload accepts genuine WebM reported as audio/webm", async () => {
    const webm = Buffer.from("1a45dfa3 9f 42 86 81 01 42 f7 81 01 42 f2 81 04 42 f3 81 08 42 82 84 77 65 62 6d".replace(/\\s/g, ""), "hex");
    const result = await run(validateVoiceUpload, {
        mimetype: "audio/webm",
        buffer: webm
    });
    assert.equal(result.nextCalled, true);
    assert.equal(result.req.validatedMedia.mime, "video/webm");
});

test("voice upload accepts genuine MP4 reported as audio/mp4", async () => {
    const mp4 = Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex");
    const result = await run(validateVoiceUpload, {
        mimetype: "audio/mp4",
        buffer: mp4
    });
    assert.equal(result.nextCalled, true);
    assert.equal(result.req.validatedMedia.mime, "video/mp4");
});
