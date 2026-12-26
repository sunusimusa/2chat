const test = require("node:test");
const assert = require("node:assert/strict");
const {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    validateMediaResponse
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
