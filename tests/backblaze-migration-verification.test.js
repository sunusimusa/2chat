const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const ENV = {
    B2_ENDPOINT: "https://s3.us-east-005.backblazeb2.com",
    B2_REGION: "us-east-005",
    B2_BUCKET_NAME: "2chat-media-upload",
    B2_KEY_ID: "test-key-id",
    B2_APPLICATION_KEY: "test-application-key"
};

function withB2Env(fn) {
    const previous = {};
    for (const [key, value] of Object.entries(ENV)) {
        previous[key] = process.env[key];
        process.env[key] = value;
    }
    return Promise.resolve().then(fn).finally(() => {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });
}

function response(status, headers = {}) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers(headers),
        async text() { return ""; }
    };
}

test("HEAD verification signs request and returns B2 object metadata", async () => {
    await withB2Env(async () => {
        const originalFetch = global.fetch;
        let request;
        global.fetch = async (url, options) => {
            request = { url, options };
            return response(200, {
                "content-length": "17",
                "content-type": "image/jpeg",
                "x-amz-meta-sha256": "a".repeat(64)
            });
        };
        try {
            const { headB2Object } = require("../config/backblaze");
            const result = await headB2Object("legacy-migration/Post/example.jpg");
            assert.deepEqual(result, {
                bytes: 17,
                contentType: "image/jpeg",
                sha256: "a".repeat(64)
            });
            assert.equal(request.options.method, "HEAD");
            assert.match(request.url, /legacy-migration/);
            assert.ok(request.options.headers.Authorization.startsWith("AWS4-HMAC-SHA256 Credential=test-key-id/"));
            assert.ok(request.options.headers["x-amz-content-sha256"]);
            assert.ok(request.options.headers["x-amz-date"]);
        } finally {
            global.fetch = originalFetch;
        }
    });
});

test("HEAD verification rejects missing objects and incomplete metadata", async () => {
    await withB2Env(async () => {
        const originalFetch = global.fetch;
        const { headB2Object } = require("../config/backblaze");
        try {
            global.fetch = async () => response(404);
            await assert.rejects(headB2Object("legacy-migration/Post/missing.jpg"), /verification failed \(404\)/);
            global.fetch = async () => response(200, {
                "content-length": "17",
                "content-type": "image/jpeg"
            });
            await assert.rejects(headB2Object("legacy-migration/Post/no-checksum.jpg"), /incomplete metadata/);
            global.fetch = async () => response(200, {
                "content-length": "0",
                "content-type": "image/jpeg",
                "x-amz-meta-sha256": "a".repeat(64)
            });
            await assert.rejects(headB2Object("legacy-migration/Post/empty.jpg"), /incomplete metadata/);
        } finally {
            global.fetch = originalFetch;
        }
    });
});

test("buffer upload signs optional SHA-256 metadata and preserves existing callers", async () => {
    await withB2Env(async () => {
        const originalFetch = global.fetch;
        const { uploadBufferToB2 } = require("../config/backblaze");
        const buffer = Buffer.from("2chat-migration-test");
        const digest = require("node:crypto").createHash("sha256").update(buffer).digest("hex");
        const requests = [];
        global.fetch = async (url, options) => {
            requests.push({ url, options });
            return response(200);
        };
        try {
            const key = "legacy-migration/Post/example.jpg";
            assert.equal(await uploadBufferToB2(buffer, "image/jpeg", key, { sha256: digest }), "b2://" + key);
            const signed = requests[0].options.headers;
            assert.equal(signed["x-amz-meta-sha256"], digest);
            assert.match(signed.Authorization, /SignedHeaders=.*x-amz-meta-sha256/);
            assert.equal(await uploadBufferToB2(buffer, "image/jpeg", "legacy-migration/Post/legacy.jpg"), "b2://legacy-migration/Post/legacy.jpg");
            assert.equal(requests[1].options.headers["x-amz-meta-sha256"], undefined);
            await assert.rejects(
                uploadBufferToB2(buffer, "image/jpeg", key, { sha256: "b".repeat(64) }),
                /must match the uploaded buffer/
            );
        } finally {
            global.fetch = originalFetch;
        }
    });
});


test("file upload streams bytes and signs the matching SHA-256 metadata", async () => {
    await withB2Env(async () => {
        const originalFetch = global.fetch;
        const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "2chat-b2-upload-test-"));
        const filePath = path.join(tempDir, "media.bin");
        const bytes = Buffer.from("2chat-streamed-b2-upload");
        const digest = require("node:crypto").createHash("sha256").update(bytes).digest("hex");
        await fs.writeFile(filePath, bytes);
        try {
            const { uploadFileToB2 } = require("../config/backblaze");
            let request;
            global.fetch = async (url, options) => {
                const chunks = [];
                for await (const chunk of options.body) chunks.push(Buffer.from(chunk));
                request = { url, options, uploaded: Buffer.concat(chunks) };
                return response(200);
            };
            const key = "legacy-migration/Post/streamed.jpg";
            assert.equal(await uploadFileToB2(filePath, "image/jpeg", key, { sha256: digest }), "b2://" + key);
            assert.deepEqual(request.uploaded, bytes);
            assert.equal(request.options.duplex, "half");
            assert.equal(request.options.headers["Content-Length"], String(bytes.length));
            assert.equal(request.options.headers["x-amz-meta-sha256"], digest);
            assert.match(request.options.headers.Authorization, /SignedHeaders=.*x-amz-meta-sha256/);
            await assert.rejects(
                uploadFileToB2(filePath, "image/jpeg", key, { sha256: "b".repeat(64) }),
                /must match the uploaded file/
            );
        } finally {
            global.fetch = originalFetch;
            await fs.rm(tempDir, { recursive: true, force: true });
        }
    });
});

test("B2 preflight uses real newline separators in SigV4 canonical request", async () => {
    const source = await fs.readFile(require.resolve("../config/backblaze"), "utf8");
    const start = source.indexOf("async function verifyB2BucketAccess");
    const end = source.indexOf("async function resolveB2Media", start);
    assert.ok(start >= 0 && end > start);
    const preflight = source.slice(start, end);
    assert.ok(preflight.includes('"host:" + config.host + "\\n" +'));
    assert.ok(preflight.includes('].join("\\n")'));
    assert.ok(!preflight.includes('"host:" + config.host + "\\\\n" +'));
});
