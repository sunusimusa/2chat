"use strict";

/**
 * Bounded migration of legacy Cloudinary-backed expert verification files.
 * Dry run: node scripts/migrate-expert-documents-to-b2.js
 * Apply: ENABLE_EXPERT_DOC_B2_MIGRATION=true node scripts/migrate-expert-documents-to-b2.js --apply
 * Optional batch size: --limit=5 (maximum 20 document files per invocation).
 *
 * Copies are verified by byte count, MIME type and SHA-256 before the database
 * reference is atomically changed. Original Cloudinary assets are never deleted.
 */
require("dotenv").config();

const mongoose = require("mongoose");
const ExpertProfile = require("../models/ExpertProfile");
const { migrateExpertVerificationDocument } = require("../services/expertVerificationB2Migration");

function parseLimit(args) {
    const value = args.find(arg => arg.startsWith("--limit="));
    if (!value) return 5;
    const limit = Number.parseInt(value.slice("--limit=".length), 10);
    if (!Number.isInteger(limit) || limit < 1) throw new Error("Batch limit must be between 1 and 20.");
    return Math.min(limit, 20);
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
    const apply = process.argv.includes("--apply");
    if (apply && process.env.ENABLE_EXPERT_DOC_B2_MIGRATION !== "true") {
        throw new Error("Set ENABLE_EXPERT_DOC_B2_MIGRATION=true to confirm expert document migration writes.");
    }
    const limit = parseLimit(process.argv.slice(2));
    await mongoose.connect(process.env.MONGO_URI);
    try {
        const filter = { "verificationRequest.evidenceDocuments.secureUrl": { $regex: "res\\.cloudinary\\.com", $options: "i" } };
        const profiles = await ExpertProfile.find(filter)
            .select("_id user verificationRequest.evidenceDocuments")
            .sort({ _id: 1 })
            .limit(limit)
            .maxTimeMS(10000)
            .lean();
        const candidates = [];
        for (const profile of profiles) {
            const documents = profile.verificationRequest?.evidenceDocuments || [];
            for (let index = 0; index < documents.length && candidates.length < limit; index++) {
                if (typeof documents[index]?.secureUrl === "string" &&
                    /res\\.cloudinary\\.com/i.test(documents[index].secureUrl) &&
                    !documents[index].storageKey?.startsWith("2chat/expert-verification/")) {
                    candidates.push({ profile, index });
                }
            }
            if (candidates.length >= limit) break;
        }

        const report = {
            mode: apply ? "BOUNDED_EXPERT_DOCUMENT_B2_MIGRATION" : "READ_ONLY_DRY_RUN",
            candidates: candidates.length,
            batchLimit: limit,
            migrated: 0,
            conflicts: 0,
            tooLarge: 0,
            failed: 0
        };
        if (apply) {
            for (const candidate of candidates) {
                try {
                    const result = await migrateExpertVerificationDocument(candidate.profile, candidate.index, { ExpertProfile });
                    if (result.status === "migrated") report.migrated++;
                    else if (result.status === "conflict") report.conflicts++;
                    else if (result.status === "too_large") report.tooLarge++;
                } catch (error) {
                    report.failed++;
                    console.error("EXPERT DOCUMENT B2 MIGRATION FAILED:", String(candidate.profile._id), candidate.index, error.message);
                    break;
                }
            }
        }
        console.log(JSON.stringify(report, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    main().catch(async error => {
        console.error("Expert document B2 migration stopped:", error.message);
        try { await mongoose.disconnect(); } catch (_) {}
        process.exitCode = 1;
    });
}

module.exports = { parseLimit };
