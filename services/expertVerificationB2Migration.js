"use strict";

const { downloadCloudinaryMediaToTemp, verifyB2Copy } = require("./cloudinaryB2MigrationSafety");
const backblaze = require("../config/backblaze");

async function migrateExpertVerificationDocument(profile, index, dependencies = {}) {
    const download = dependencies.download || downloadCloudinaryMediaToTemp;
    const upload = dependencies.upload || backblaze.uploadFileToB2;
    const head = dependencies.head || backblaze.headB2Object;
    const remove = dependencies.remove || backblaze.deleteVideoFromB2;
    const makeKey = dependencies.makeKey || backblaze.makeB2ObjectKey;
    const update = dependencies.update || (async (filter, operation) => {
        const ExpertProfile = dependencies.ExpertProfile || require("../models/ExpertProfile");
        return ExpertProfile.updateOne(filter, operation);
    });

    const document = profile?.verificationRequest?.evidenceDocuments?.[index];
    if (!profile?._id || !document || typeof document.secureUrl !== "string") {
        return { status: "skipped" };
    }
    if (document.storageKey?.startsWith("2chat/expert-verification/") ||
        document.secureUrl.startsWith("b2://")) {
        return { status: "skipped" };
    }
    if (!document.secureUrl.includes("res.cloudinary.com")) {
        return { status: "skipped" };
    }

    let media;
    let b2Key = "";
    try {
        media = await download(document.secureUrl, { maxBytes: 5 * 1024 * 1024 });
        if (media.bytes > 5 * 1024 * 1024) return { status: "too_large" };
        const extension = String(document.format || "bin").toLowerCase();
        b2Key = makeKey(
            "2chat/expert-verification/" + String(profile.user || profile._id),
            "document." + extension
        );
        const b2Ref = await upload(media.filePath, media.contentType, b2Key, { sha256: media.sha256 });
        const receipt = {
            bytes: media.bytes,
            contentType: media.contentType,
            sha256: media.sha256
        };
        verifyB2Copy(receipt, await head(b2Key));
        const field = "verificationRequest.evidenceDocuments." + index;
        const result = await update(
            { _id: profile._id, [field + ".secureUrl"]: document.secureUrl },
            { $set: {
                [field + ".secureUrl"]: b2Ref,
                [field + ".storageKey"]: b2Key,
                [field + ".publicId"]: ""
            } }
        );
        if (!result || result.modifiedCount !== 1) {
            await remove(b2Key);
            return { status: "conflict" };
        }
        return { status: "migrated" };
    } catch (error) {
        if (b2Key) {
            await remove(b2Key).catch(cleanupError => {
                console.error("EXPERT DOCUMENT B2 ORPHAN CLEANUP ERROR:", cleanupError.message);
            });
        }
        throw error;
    } finally {
        if (media?.cleanup) await media.cleanup().catch(() => {});
    }
}

module.exports = { migrateExpertVerificationDocument };
