"use strict";

const { validateStatusMedia } = require("../utils/statusMediaValidation");
const backblaze = require("../config/backblaze");

async function migrateStatusMediaRecord(status, dependencies = {}) {
    const validate = dependencies.validate || validateStatusMedia;
    const upload = dependencies.upload || backblaze.uploadBufferToB2;
    const makeKey = dependencies.makeKey || backblaze.makeB2ObjectKey;
    const remove = dependencies.remove || backblaze.deleteVideoFromB2;
    const update = dependencies.update || (async (filter, operation) => {
        const Status = dependencies.Status || require("../models/Status");
        return Status.updateOne(filter, operation);
    });

    if (!status || !status._id || typeof status.media !== "string" || !status.media.startsWith("data:")) {
        return { status: "skipped" };
    }

    const validation = validate(status.media, status.mediaType);
    if (!validation.valid) return { status: "invalid" };

    const payload = status.media.slice(status.media.indexOf(",") + 1);
    const buffer = Buffer.from(payload, "base64");
    const extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/webp": "webp",
        "video/mp4": "mp4",
        "video/webm": "webm"
    }[validation.mimeType];
    if (!extension) return { status: "invalid" };

    const key = makeKey("2chat/statuses/legacy/" + String(status._id), "status." + extension);
    let storedRef = "";
    try {
        storedRef = await upload(buffer, validation.mimeType, key);
        const result = await update(
            { _id: status._id, media: status.media },
            { $set: { media: storedRef } }
        );
        if (!result || result.modifiedCount !== 1) {
            await remove(key);
            return { status: "conflict" };
        }
        return { status: "migrated" };
    } catch (error) {
        if (storedRef) {
            await remove(key).catch(cleanupError => {
                console.error("LEGACY STATUS B2 ORPHAN CLEANUP ERROR:", cleanupError.message);
            });
        }
        throw error;
    }
}

module.exports = { migrateStatusMediaRecord };
