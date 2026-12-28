const test = require("node:test");
const assert = require("node:assert/strict");
const {
    sourceHash,
    buildMigrationIdentity,
    buildCompareAndSetUpdate
} = require("../services/cloudinaryB2MigrationState");

const source = "https://res.cloudinary.com/demo/image/upload/sample.jpg";
const documentId = "0123456789abcdef01234567";

test("migration identity hashes the source and never stores the raw URL", () => {
    const identity = buildMigrationIdentity({
        model: "Post", documentId, field: "image", sourceUrl: source
    });
    assert.equal(identity.sourceHash, sourceHash(source));
    assert.equal(Object.hasOwn(identity, "sourceUrl"), false);
    assert.equal(identity.arrayIndex, -1);
});

test("array migration identity requires an explicit array index", () => {
    assert.throws(() => buildMigrationIdentity({
        model: "Message", documentId, field: "images", sourceUrl: source
    }), /Array index/);
    const identity = buildMigrationIdentity({
        model: "Message", documentId, field: "images", arrayIndex: 2, sourceUrl: source
    });
    const update = buildCompareAndSetUpdate(identity, source, "b2://legacy-migration/message/abc.jpg");
    assert.deepEqual(update.filter, { _id: documentId, "images.2": source });
    assert.deepEqual(update.update, { $set: { "images.2": "b2://legacy-migration/message/abc.jpg" } });
});

test("compare-and-set update is constrained to the exact original source value", () => {
    const identity = buildMigrationIdentity({
        model: "PagePost", documentId, field: "mediaUrl", sourceUrl: source
    });
    const update = buildCompareAndSetUpdate(identity, source, "b2://legacy-migration/page-post/abc.jpg");
    assert.deepEqual(update.filter, { _id: documentId, mediaUrl: source });
    assert.throws(() => buildCompareAndSetUpdate(identity, source + "?changed=1", "b2://legacy-migration/a.jpg"), /does not match/);
});

test("ShortVideo migration atomically marks the stored video as Backblaze", () => {
    const identity = buildMigrationIdentity({
        model: "ShortVideo",
        documentId,
        field: "video",
        sourceUrl: source
    });
    const update = buildCompareAndSetUpdate(identity, source, "b2://2chat/shorts/example.mp4");
    assert.deepEqual(update.filter, { _id: documentId, video: source });
    assert.deepEqual(update.update, {
        $set: {
            video: "b2://2chat/shorts/example.mp4",
            videoStorage: "backblaze"
        }
    });
});

test("migration targets and B2 keys are strictly allowlisted", () => {
    assert.doesNotThrow(() => buildMigrationIdentity({
        model: "User", documentId, field: "avatar", sourceUrl: source
    }));
    assert.doesNotThrow(() => buildMigrationIdentity({
        model: "Status", documentId, field: "media", sourceUrl: source
    }));
    assert.throws(() => buildMigrationIdentity({
        model: "UnknownModel", documentId, field: "media", sourceUrl: source
    }), /Unsupported/);
    const identity = buildMigrationIdentity({
        model: "Post", documentId, field: "image", sourceUrl: source
    });
    assert.throws(() => buildCompareAndSetUpdate(identity, source, "https://evil.example/a.jpg"), /Invalid Backblaze/);
});
