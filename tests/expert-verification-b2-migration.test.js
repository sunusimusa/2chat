"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { migrateExpertVerificationDocument } = require("../services/expertVerificationB2Migration");

const profile = {
    _id: "507f1f77bcf86cd799439011",
    user: "507f1f77bcf86cd799439012",
    verificationRequest: {
        evidenceDocuments: [{
            secureUrl: "https://res.cloudinary.com/demo/image/upload/v123/2chat/expert/certificate.pdf",
            storageKey: "",
            publicId: "2chat/expert/certificate",
            format: "pdf"
        }]
    }
};
const media = {
    filePath: "/tmp/expert-certificate.pdf",
    bytes: 12,
    contentType: "application/pdf",
    sha256: "a".repeat(64),
    cleanup: async () => {}
};

test("legacy expert documents are verified in B2 before their private reference is replaced", async () => {
    let filter;
    let operation;
    let cleaned = false;
    const result = await migrateExpertVerificationDocument(profile, 0, {
        download: async () => ({ ...media, cleanup: async () => { cleaned = true; } }),
        makeKey: (folder, name) => folder + "/" + name,
        upload: async (_path, _mime, key, options) => {
            assert.equal(options.sha256, media.sha256);
            return "b2://" + key;
        },
        head: async () => ({ bytes: media.bytes, contentType: media.contentType, sha256: media.sha256 }),
        update: async (f, op) => { filter = f; operation = op; return { modifiedCount: 1 }; },
        remove: async () => { throw new Error("Unexpected cleanup"); }
    });
    assert.deepEqual(result, { status: "migrated" });
    assert.equal(filter._id, profile._id);
    assert.equal(filter["verificationRequest.evidenceDocuments.0.secureUrl"], profile.verificationRequest.evidenceDocuments[0].secureUrl);
    assert.equal(operation.$set["verificationRequest.evidenceDocuments.0.storageKey"], "2chat/expert-verification/" + profile.user + "/document.pdf");
    assert.equal(operation.$set["verificationRequest.evidenceDocuments.0.publicId"], "");
    assert.equal(cleaned, true);
});

test("expert document migration deletes the B2 copy if the compare-and-set loses a race", async () => {
    const removed = [];
    const result = await migrateExpertVerificationDocument(profile, 0, {
        download: async () => media,
        makeKey: () => "2chat/expert-verification/member/document.pdf",
        upload: async () => "b2://2chat/expert-verification/member/document.pdf",
        head: async () => ({ bytes: media.bytes, contentType: media.contentType, sha256: media.sha256 }),
        update: async () => ({ modifiedCount: 0 }),
        remove: async key => { removed.push(key); }
    });
    assert.deepEqual(result, { status: "conflict" });
    assert.deepEqual(removed, ["2chat/expert-verification/member/document.pdf"]);
});

test("already migrated or unrelated expert document URLs are skipped", async () => {
    const migrated = {
        ...profile,
        verificationRequest: { evidenceDocuments: [{
            secureUrl: "b2://2chat/expert-verification/member/document.pdf",
            storageKey: "2chat/expert-verification/member/document.pdf",
            format: "pdf"
        }] }
    };
    assert.deepEqual(await migrateExpertVerificationDocument(migrated, 0, {}), { status: "skipped" });
});
