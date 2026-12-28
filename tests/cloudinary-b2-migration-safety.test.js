const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const {
    DEFAULT_MAX_BYTES,
    validateCloudinaryDeliveryUrl,
    createAuthenticatedCloudinaryDownloadUrl,
    validateMediaResponse,
    downloadCloudinaryMedia,
    downloadCloudinaryMediaToTemp,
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
    assert.deepEqual(
        validateMediaResponse(headers({ "content-type": "application/pdf", "content-length": "2048" })),
        { contentLength: 2048, contentType: "application/pdf" }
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


test("authenticated Cloudinary media retries once using a short-lived SDK-signed download URL", async () => {\n    const bytes = Buffer.from("private-2chat-voice");\n    const requested = [];\n    const result = await downloadCloudinaryMediaToTemp("https://res.cloudinary.com/demo/video/authenticated/v1234567890/voice/note.mp4", {\n        fetchImpl: async url => {\n            requested.push(String(url));\n            if (requested.length === 1) return new Response(null, { status: 401 });\n            return new Response(bytes, { status: 200, headers: { "content-type": "video/mp4", "content-length": String(bytes.length) } });\n        },\n        createAuthenticatedDownloadUrl: source => {\n            assert.match(source, /video\\/authenticated\\/v1234567890\\/voice\\/note\\.mp4/);\n            return new URL("https://api.cloudinary.com/v1_1/demo/video/download?signature=temporary");\n        }\n    });\n    try {\n        assert.equal(requested.length, 2);\n        assert.equal(result.bytes, bytes.length);\n        assert.equal(result.contentType, "video/mp4");\n    } finally { await result.cleanup(); }\n});\n\ntest("signed private download URL parser only accepts private/authenticated Cloudinary assets", () => {\n    let captured;\n    const cloudinary = { utils: { private_download_url: (publicId, format, options) => {\n        captured = { publicId, format, options };\n        return "https://api.cloudinary.com/v1_1/demo/video/download?signature=secret";\n    } } };\n    const signed = createAuthenticatedCloudinaryDownloadUrl(\n        "https://res.cloudinary.com/demo/video/authenticated/v1234567890/folder/voice.mp4", { cloudinary }\n    );\n    assert.equal(signed.hostname, "api.cloudinary.com");\n    assert.deepEqual({ publicId: captured.publicId, format: captured.format, resourceType: captured.options.resource_type, type: captured.options.type },\n        { publicId: "folder/voice", format: "mp4", resourceType: "video", type: "authenticated" });\n    assert.throws(() => createAuthenticatedCloudinaryDownloadUrl(\n        "https://res.cloudinary.com/demo/video/upload/folder/voice.mp4", { cloudinary }\n    ), /not a supported private delivery URL/);\n});\n\ntest("downloader reports safe Cloudinary delivery metadata for 401 responses", async () => {
    await assert.rejects(
        downloadCloudinaryMediaToTemp("https://res.cloudinary.com/demo/image/authenticated/v1234567890/folder/voice.mp3", {
            fetchImpl: async () => new Response(null, {
                status: 401,
                headers: { "content-type": "text/plain" }
            })
        }),
        /status 401 .*resource_type=image, delivery_type=authenticated, x_cld_error=absent, www_authenticate=absent/
    );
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


test("disk downloader writes a private temp file, hashes it and cleans up idempotently", async () => {
    const bytes = Buffer.from("2chat-disk-backed-media");
    const result = await downloadCloudinaryMediaToTemp(
        "https://res.cloudinary.com/demo/image/upload/a.jpg",
        {
            fetchImpl: async () => new Response(bytes, {
                status: 200,
                headers: { "content-type": "image/jpeg", "content-length": String(bytes.length) }
            })
        }
    );
    try {
        assert.equal(result.bytes, bytes.length);
        assert.equal(result.contentType, "image/jpeg");
        assert.equal(await fs.readFile(result.filePath, "utf8"), bytes.toString());
        assert.equal(result.sha256, require("node:crypto").createHash("sha256").update(bytes).digest("hex"));
        const stats = await fs.stat(result.filePath);
        assert.ok(stats.isFile());
    } finally {
        await result.cleanup();
        await result.cleanup();
    }
    await assert.rejects(fs.stat(result.filePath), { code: "ENOENT" });
});

test("disk downloader removes partial temp files when streamed validation fails", async () => {
    const mismatch = new Response(Buffer.from("short"), {
        status: 200,
        headers: { "content-type": "image/jpeg", "content-length": "99" }
    });
    await assert.rejects(
        downloadCloudinaryMediaToTemp(
            "https://res.cloudinary.com/demo/image/upload/a.jpg",
            { fetchImpl: async () => mismatch }
        ),
        /did not match Content-Length/
    );
});
