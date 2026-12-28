const crypto = require("node:crypto");
const {
    buildMigrationIdentity,
    buildCompareAndSetUpdate
} = require("./cloudinaryB2MigrationState");
const {
    downloadCloudinaryMediaToTemp,
    verifyB2Copy
} = require("./cloudinaryB2MigrationSafety");
const {
    claimMigration,
    markUploaded,
    markVerified,
    markUpdated,
    markStale,
    markFailed
} = require("./cloudinaryB2MigrationLedger");

const EXTENSIONS = Object.freeze({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/avif": "avif",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/webm": "webm",
    "audio/x-m4a": "m4a",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov"
});

function deterministicB2Key(identity, contentType) {
    const extension = EXTENSIONS[contentType];
    if (!extension) throw new Error("Unsupported media type for B2 migration key.");
    const model = identity.model.toLowerCase();
    const field = identity.field.toLowerCase();
    const index = identity.arrayIndex >= 0 ? "-" + identity.arrayIndex : "";
    return "2chat/legacy-migration/" + model + "/" + identity.documentId + "/" +
        field + index + "-" + identity.sourceHash.slice(0, 20) + "." + extension;
}

function errorCode(error) {
    const message = String(error && error.message || "");
    if (/size limit/i.test(message)) return "MEDIA_TOO_LARGE";
    if (/unsupported media type/i.test(message)) return "UNSUPPORTED_MEDIA";
    if (/redirect/i.test(message)) return "SOURCE_REDIRECT";
    if (/verification/i.test(message)) return "B2_VERIFY_FAILED";
    if (/download/i.test(message)) return "SOURCE_DOWNLOAD_FAILED";
    return "MIGRATION_STEP_FAILED";
}

/**
 * Processes exactly one legacy media value. Dependencies are injectable for
 * deterministic tests; production callers must execute one item at a time.
 */
async function migrateOneCloudinaryValueUnlocked({
    Model,
    Ledger,
    model,
    documentId,
    field,
    arrayIndex = -1,
    sourceUrl,
    download = downloadCloudinaryMediaToTemp,
    upload = require("../config/backblaze").uploadFileToB2,
    head = require("../config/backblaze").headB2Object
}) {
    if (!Model || !Ledger) throw new Error("Migration models are required.");
    const identity = buildMigrationIdentity({ model, documentId, field, arrayIndex, sourceUrl });
    if (!/cloudinary\.com/i.test(sourceUrl)) {
        throw new Error("Source is not a legacy Cloudinary delivery URL.");
    }

    const claim = await claimMigration(Ledger, identity);
    if (!claim) return { status: "not_claimed", identity };

    let downloadedMedia = null;
    try {
        let checkpoint = claim.stage || "pending";
        let receipt = {
            b2Key: claim.b2Key,
            bytes: claim.bytes,
            contentType: claim.contentType,
            sha256: claim.sha256
        };

        if (checkpoint === "pending") {
            const media = await download(sourceUrl);
            downloadedMedia = media;
            const key = deterministicB2Key(identity, media.contentType);
            const b2Key = await upload(media.filePath, media.contentType, key, { sha256: media.sha256 });
            receipt = {
                b2Key,
                bytes: media.bytes,
                contentType: media.contentType,
                sha256: media.sha256
            };
            const saved = await markUploaded(Ledger, identity, receipt);
            if (!saved) throw new Error("Could not persist B2 upload receipt.");
            checkpoint = "uploaded";
        }

        if (checkpoint === "uploaded" || checkpoint === "verified") {
            if (typeof receipt.b2Key !== "string" || !receipt.b2Key.startsWith("b2://")) {
                throw new Error("Migration checkpoint is missing its B2 object key.");
            }
            const verifiedObject = await head(receipt.b2Key.slice(5));
            verifyB2Copy(receipt, verifiedObject);
            if (checkpoint === "uploaded") {
                const saved = await markVerified(Ledger, identity, {
                    exists: true,
                    bytes: verifiedObject.bytes,
                    contentType: verifiedObject.contentType,
                    sha256: verifiedObject.sha256
                });
                if (!saved) throw new Error("Could not persist B2 verification checkpoint.");
                checkpoint = "verified";
            }
        } else if (checkpoint !== "updated") {
            throw new Error("Unknown migration checkpoint.");
        }

        const compareAndSet = buildCompareAndSetUpdate(identity, sourceUrl, receipt.b2Key);
        const result = await Model.updateOne(compareAndSet.filter, compareAndSet.update);
        if (result.modifiedCount !== 1) {
            // Recover the narrow crash window where MongoDB was updated but the
            // ledger completion write did not happen. Never overwrite a newer value.
            if (typeof Model.findById === "function") {
                const current = await Model.findById(documentId).select(field).lean();
                const currentValue = current && (arrayIndex >= 0
                    ? current[field]?.[arrayIndex]
                    : current[field]);
                if (currentValue === receipt.b2Key) {
                    const completed = await markUpdated(Ledger, identity);
                    if (completed) return {
                        status: "updated",
                        identity,
                        bytes: receipt.bytes,
                        contentType: receipt.contentType,
                        recovered: true
                    };
                }
            }
            await markStale(Ledger, identity);
            return { status: "stale", identity };
        }

        const completed = await markUpdated(Ledger, identity);
        if (!completed) {
            throw new Error("Media field changed but migration ledger completion could not be recorded.");
        }
        return {
            status: "updated",
            identity,
            bytes: receipt.bytes,
            contentType: receipt.contentType
        };
    } catch (error) {
        await markFailed(Ledger, identity, errorCode(error)).catch(() => false);
        throw error;
    } finally {
        if (downloadedMedia && typeof downloadedMedia.cleanup === "function") {
            await downloadedMedia.cleanup().catch(() => {});
        }
    }
}


async function migrateOneCloudinaryValue(options) {
    const Lock = options.Lock || require("../models/CloudinaryB2MigrationLock");
    const { withMigrationLock } = require("./cloudinaryB2MigrationLock");
    return withMigrationLock(
        Lock,
        () => migrateOneCloudinaryValueUnlocked(options),
        { ownerToken: options.lockOwnerToken }
    );
}

module.exports = { deterministicB2Key, migrateOneCloudinaryValue };

