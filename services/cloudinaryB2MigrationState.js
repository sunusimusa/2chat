const crypto = require("node:crypto");

const ALLOWED_TARGETS = Object.freeze({
    User: ["avatar", "cover"],
    Post: ["image", "images", "video"],
    Message: ["image", "images", "voice", "replyImage", "replyVoice"],
    Group: ["avatar", "cover"],
    GroupMessage: ["image", "voice", "replyImage"],
    Page: ["avatar", "cover"],
    PagePost: ["mediaUrl"],
    Status: ["media", "avatar"],
    ShortVideo: ["video", "avatar"]
});

function sourceHash(value) {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error("A non-empty source URL is required.");
    }
    return crypto.createHash("sha256").update(value).digest("hex");
}

function assertAllowedTarget(model, field) {
    if (!ALLOWED_TARGETS[model] || !ALLOWED_TARGETS[model].includes(field)) {
        throw new Error("Unsupported Cloudinary migration target.");
    }
}

function buildMigrationIdentity({ model, documentId, field, arrayIndex = -1, sourceUrl }) {
    assertAllowedTarget(model, field);
    if (!/^[a-f0-9]{24}$/i.test(String(documentId))) {
        throw new Error("Invalid migration document ID.");
    }
    if (!Number.isInteger(arrayIndex) || arrayIndex < -1) {
        throw new Error("Invalid media array index.");
    }
    const isArrayField = (model === "Post" && field === "images") ||
        (model === "Message" && field === "images");
    if (isArrayField !== (arrayIndex >= 0)) {
        throw new Error("Array index does not match the selected media field.");
    }
    return {
        model,
        documentId: String(documentId),
        field,
        arrayIndex,
        sourceHash: sourceHash(sourceUrl)
    };
}

function buildCompareAndSetUpdate(identity, sourceUrl, b2Key) {
    const expectedHash = sourceHash(sourceUrl);
    if (expectedHash !== identity.sourceHash) {
        throw new Error("Source URL does not match the migration identity.");
    }
    if (typeof b2Key !== "string" || !/^b2:\/\/[A-Za-z0-9._!\-/]+$/.test(b2Key)) {
        throw new Error("Invalid Backblaze media key.");
    }
    const fieldPath = identity.arrayIndex >= 0
        ? identity.field + "." + identity.arrayIndex
        : identity.field;
    const set = { [fieldPath]: b2Key };
    if (identity.model === "ShortVideo" && identity.field === "video") {
        set.videoStorage = "backblaze";
    }
    return {
        filter: { _id: identity.documentId, [fieldPath]: sourceUrl },
        update: { $set: set }
    };
}

module.exports = {
    ALLOWED_TARGETS,
    sourceHash,
    assertAllowedTarget,
    buildMigrationIdentity,
    buildCompareAndSetUpdate
};
