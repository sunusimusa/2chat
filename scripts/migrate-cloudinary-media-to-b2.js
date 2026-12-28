"use strict";

/**
 * Bounded, resumable migration of legacy Cloudinary URLs across all allowlisted
 * 2Chat media fields. Dry run is the default.
 *
 * Dry run: node scripts/migrate-cloudinary-media-to-b2.js
 * Apply: ENABLE_CLOUDINARY_B2_MIGRATION=true node scripts/migrate-cloudinary-media-to-b2.js --apply
 * Optional: --limit=5 (maximum 25 media values per invocation).
 *
 * Every object is downloaded with redirects disabled, streamed to B2, checked
 * by HEAD byte count/MIME/SHA-256, then compare-and-set into MongoDB. Source
 * Cloudinary assets are never deleted. Re-run until remainingCloudinaryValues=0.
 */
require("dotenv").config();

const mongoose = require("mongoose");
const { TARGETS, buildCloudinaryCountPipeline } = require("./audit-cloudinary-media");
const { migrateOneCloudinaryValue } = require("../services/cloudinaryB2MigrationRunner");
const Ledger = require("../models/CloudinaryB2Migration");

function parseLimit(args) {
    const value = args.find(arg => arg.startsWith("--limit="));
    if (!value) return 5;
    const limit = Number.parseInt(value.slice("--limit=".length), 10);
    if (!Number.isInteger(limit) || limit < 1) throw new Error("Batch limit must be between 1 and 25.");
    return Math.min(limit, 25);
}

function isCloudinaryUrl(value) {
    return typeof value === "string" && /cloudinary\.com/i.test(value);
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
    const apply = process.argv.includes("--apply");
    if (apply && process.env.ENABLE_CLOUDINARY_B2_MIGRATION !== "true") {
        throw new Error("Set ENABLE_CLOUDINARY_B2_MIGRATION=true to confirm Cloudinary-to-B2 migration writes.");
    }
    const limit = parseLimit(process.argv.slice(2));
    await mongoose.connect(process.env.MONGO_URI);
    try {
        const report = {
            mode: apply ? "BOUNDED_CLOUDINARY_TO_B2_MIGRATION" : "READ_ONLY_DRY_RUN",
            batchLimit: limit,
            candidates: 0,
            migrated: 0,
            notClaimed: 0,
            conflicts: 0,
            failed: 0,
            results: []
        };
        let remaining = limit;
        let stop = false;

        for (const target of TARGETS) {
            if (remaining <= 0 || stop) break;
            const Model = mongoose.model(target.model);
            for (const field of target.fields) {
                if (remaining <= 0 || stop) break;
                const documents = await Model.find({
                    [field]: { $regex: "cloudinary\\.com", $options: "i" }
                }).select("_id " + field).sort({ _id: 1 }).limit(remaining).maxTimeMS(8000).lean();

                const candidates = [];
                for (const document of documents) {
                    const value = document[field];
                    if (Array.isArray(value)) {
                        for (let index = 0; index < value.length && candidates.length < remaining; index++) {
                            if (isCloudinaryUrl(value[index])) {
                                candidates.push({
                                    documentId: String(document._id),
                                    arrayIndex: index,
                                    sourceUrl: value[index]
                                });
                            }
                        }
                    } else if (isCloudinaryUrl(value)) {
                        candidates.push({
                            documentId: String(document._id),
                            arrayIndex: -1,
                            sourceUrl: value
                        });
                    }
                    if (candidates.length >= remaining) break;
                }

                for (const candidate of candidates) {
                    report.candidates++;
                    remaining--;
                    if (!apply) continue;
                    try {
                        const result = await migrateOneCloudinaryValue({
                            Model, Ledger, model: target.model, field, ...candidate
                        });
                        if (result.status === "updated") report.migrated++;
                        else if (result.status === "not_claimed") report.notClaimed++;
                        else if (result.status === "stale") report.conflicts++;
                        report.results.push({ model: target.model, field, status: result.status });
                        if (result.status === "locked") {
                            stop = true;
                            break;
                        }
                    } catch (error) {
                        report.failed++;
                        report.results.push({ model: target.model, field, status: "failed" });
                        console.error("CLOUDINARY B2 MIGRATION FAILED:", target.model, field, candidate.documentId, error.message);
                        stop = true;
                        break;
                    }
                }
            }
        }

        if (apply) {
            let remainingCloudinaryValues = 0;
            for (const target of TARGETS) {
                const Model = mongoose.model(target.model);
                for (const field of target.fields) {
                    const [countResult = {}] = await Model.aggregate(
                        buildCloudinaryCountPipeline(field)
                    ).option({ maxTimeMS: 8000 });
                    remainingCloudinaryValues += Number(countResult.urls || 0);
                }
            }
            report.remainingCloudinaryValues = remainingCloudinaryValues;
        } else {
            report.note = "Dry run only. No B2 objects or database records were changed.";
        }
        console.log(JSON.stringify(report, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    main().catch(async error => {
        console.error("Cloudinary-to-B2 migration stopped:", error.message);
        try { await mongoose.disconnect(); } catch (_) {}
        process.exitCode = 1;
    });
}

module.exports = { parseLimit, isCloudinaryUrl };
