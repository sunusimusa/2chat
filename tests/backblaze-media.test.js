const test = require("node:test");
const assert = require("node:assert/strict");

process.env.B2_ENDPOINT = "https://s3.us-east-005.backblazeb2.com";
process.env.B2_REGION = "us-east-005";
process.env.B2_BUCKET_NAME = "2chat-media-upload";
process.env.B2_KEY_ID = "test-key-id";
process.env.B2_APPLICATION_KEY = "test-application-key";

const {
    makeB2ObjectKey,
    resolveB2MediaDeep,
    addPlaybackUrls,
    deleteVideoFromB2
} = require("../config/backblaze");

test("B2 object keys are unique and remain inside the requested media folder", () => {
    const first = makeB2ObjectKey("2chat/posts/images", "photo.JPG");
    const second = makeB2ObjectKey("2chat/posts/images", "photo.JPG");

    assert.match(first, /^2chat\/posts\/images\/[0-9a-f-]+\.jpg$/i);
    assert.notEqual(first, second);
});

test("API media resolver signs B2 markers recursively and preserves legacy URLs and dates", () => {
    const createdAt = new Date("2026-12-26T00:00:00.000Z");
    const payload = {
        image: "b2://2chat/posts/images/example.jpg",
        images: ["b2://2chat/chat-images/photo.png", "https://res.cloudinary.com/demo/image/upload/legacy.jpg"],
        nested: { voice: "b2://2chat/chat-voice/voice.webm" },
        createdAt
    };

    const resolved = resolveB2MediaDeep(payload);

    assert.match(resolved.image, /^https:\/\/s3\.us-east-005\.backblazeb2\.com\/2chat-media-upload\//);
    assert.match(resolved.images[0], /X-Amz-Signature=/);
    assert.equal(resolved.images[1], payload.images[1]);
    assert.match(resolved.nested.voice, /X-Amz-Signature=/);
    assert.equal(resolved.createdAt, createdAt);
    assert.doesNotMatch(JSON.stringify(resolved), /b2:\/\//);
});

test("Short playback signing accepts both raw and migrated b2:// object keys", async () => {
    const raw = await addPlaybackUrls({
        videoStorage: "backblaze",
        video: "2chat/shorts/member/raw.mp4"
    });
    const migrated = await addPlaybackUrls({
        videoStorage: "backblaze",
        video: "b2://2chat/shorts/member/migrated.mp4"
    });
    assert.match(raw.video, /2chat%2Fshorts|2chat\/shorts/);
    assert.match(migrated.video, /2chat%2Fshorts|2chat\/shorts/);
    assert.doesNotMatch(migrated.video, /b2%3A|b2:\/\//);
    assert.match(raw.video, /X-Amz-Signature=/);
    assert.match(migrated.video, /X-Amz-Signature=/);
});

test("profile avatar and cover uploads use Backblaze rather than Cloudinary", () => {
    const authController = require("node:fs").readFileSync(
        require("node:path").join(__dirname, "../controllers/authController.js"),
        "utf8"
    );
    assert.ok(authController.includes('makeB2ObjectKey("2chat/avatars/"'));
    assert.ok(authController.includes('makeB2ObjectKey("2chat/covers/"'));
    assert.ok(authController.includes("uploadBufferToB2(req.file.buffer"));
    assert.ok(!authController.includes('require("../config/cloudinary")'));
});

test("B2 deletion rejects unsafe keys before making a request", async () => {
    const originalFetch = global.fetch;
    let requests = 0;
    global.fetch = async () => {
        requests++;
        throw new Error("Unexpected network request");
    };

    try {
        const invalidKeys = [
            "other-app/private/file.mp4",
            "2chat/private/../file.mp4",
            "2chat/private//file.mp4",
            "2chat//private/file.mp4",
            "2chat/private\\file.mp4",
            "2chat/private/./file.mp4"
        ];

        for (const key of invalidKeys) {
            await assert.rejects(
                deleteVideoFromB2(key),
                /Invalid Backblaze media key/,
                "Expected unsafe key to be rejected: " + key
            );
        }
        assert.equal(requests, 0);
    } finally {
        global.fetch = originalFetch;
    }
});
