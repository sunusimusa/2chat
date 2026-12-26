const test = require("node:test");
const assert = require("node:assert/strict");
const {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    validateMediaResponse,
    downloadCloudinaryMedia,
    verifyB2Copy
} = require("../services/cloudinaryB2MigrationSafety");

function headers(values) {
    return { get: name => values[name.toLowerCase()] || null };
}

test("accepts only HTTPS Cloudinary delivery URLs", () => {
    const url = validateCloudinaryDeliveryUrl("https://res.cloudinary.com/demo/image/upload/sample.jpg");
    assert.equal(url.hostname, "res.cloudinary.com");
    assert.throws(() => validateCloudinaryDeliveryUrl("http://res.cloudinary.com/demo/image/upload/sample.jpg"));
    assert.throws(() => validateCloudinaryDeliveryUrl("https://evil.example/demo.jpg"));
    assert.throws(() => validateCloudinaryDeliveryUrl("https://res.cloudinary.com.evil.example/demo.jpg"));
    assert.throws(() => validateCloudinaryDeliveryUrl("https://user:pass@res.cloudinary.com/demo.jpg"));
    assert.throws(() => validateCloudinaryDeliveryUrl("https://res.cloudinary.com:8443/demo.jpg"));
});

test("rejects malformed and oversized source URLs", () => {
    assert.throws(() => validateCloudinaryDeliveryUrl("not a URL"));
    assert.throws(() => validateCloudinaryDeliveryUrl("x".repeat(4097)));
});

test("enforces media type and declared content length limits", () => {
    assert.equal(DEFAULT_MAX_BYTES, 40 * 1024 * 1024);
    assert.deepEqual(
        validateMediaResponse(headers({ "content-type": "image/jpeg", "content-length": "1024" })),
        { contentLength: 1024, contentType: "image/jpeg" }
    );
    assert.throws(() => validateMediaResponse(headers({
        "content-type": "application/octet-stream",
        "content-length": "100"
    })), /unsupported media type/);
    assert.throws(() => validateMediaResponse(headers({
        "content-type": "image/png",
        "content-length": String(DEFAULT_MAX_BYTES + 1)
    })), /size limit/);
});


test("downloader rejects redirects before following them", async () => {
    await assert.rejects(
        downloadCloudinaryMedia("https://res.cloudinary.com/demo/image/upload/a.jpg", {
            fetchImpl: async () => new Response(null, { status: 302, headers: { location: "https://evil.example/a.jpg" } })
        }),
        /redirects are not permitted/
    );
});

test("downloader enforces streamed size limits and verifies content length", async () => {
    const url = "https://res.cloudinary.com/demo/image/upload/a.jpg";
    const oversized = new Response(new Uint8Array(16), {
        status: 200,
        headers: { "content-type": "image/jpeg", "content-length": "16" }
    });
    await assert.rejects(
        downloadCloudinaryMedia(url, { maxBytes: 8, fetchImpl: async () => oversized }),
        /size limit/
    );

    const mismatch = new Response(new Uint8Array(4), {
        status: 200,
        headers: { "content-type": "image/jpeg", "content-length": "8" }
    });
    await assert.rejects(
        downloadCloudinaryMedia(url, { fetchImpl: async () => mismatch }),
        /did not match Content-Length/
    );
});

test("downloader returns bytes, MIME type and SHA-256 for a valid file", async () => {
    const bytes = Buffer.from("2chat-safe-media");
    const result = await downloadCloudinaryMedia(
        "https://res.cloudinary.com/demo/image/upload/a.jpg",
        {
            fetchImpl: async () => new Response(bytes, {
                status: 200,
                headers: { "content-type": "image/jpeg", "content-length": String(bytes.length) }
            })
        }
    );
    assert.equal(result.bytes, bytes.length);
    assert.equal(result.contentType, "image/jpeg");
    assert.equal(result.buffer.toString(), bytes.toString());
    assert.match(result.sha256, /^[a-f0-9]{64}$/);
});

test("B2 verification requires matching bytes, MIME type and SHA-256", () => {
    const expected = {
        bytes: 17,
        contentType: "image/jpeg",
        sha256: "a".repeat(64)
    };
    assert.equal(verifyB2Copy(expected, { ...expected }), true);
    assert.throws(() => verifyB2Copy(expected, { ...expected, bytes: 18 }), /did not match/);
    assert.throws(() => verifyB2Copy(expected, { ...expected, contentType: "image/png" }), /did not match/);
    assert.throws(() => verifyB2Copy(expected, { ...expected, sha256: "b".repeat(64) }), /did not match/);
});
