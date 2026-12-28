"use strict";

/**
 * Bounded, compare-and-set migration of legacy Status data URIs to B2.
 *
 * Dry run: node scripts/migrate-legacy-status-media.js
 * Apply: ENABLE_STATUS_B2_MIGRATION=true node scripts/migrate-legacy-status-media.js --apply
 * Optional: --limit=25 (maximum 100 per invocation)
 *
 * Re-run the apply command until the remaining count reaches zero.
 * Invalid records are reported by ID only and are never overwritten.
 */
require("dotenv").config();

const mongoose = require("mongoose");
const Status = require("../models/Status");
const { migrateStatusMediaRecord } = require("../services/statusB2Migration");

function parseLimit(args) {
    const value = args.find(arg => arg.startsWith("--limit="));
    if (!value) return 25;
    const limit = Number.parseInt(value.slice("--limit=".length), 10);
    if (!Number.isInteger(limit) || limit < 1) throw new Error("Batch limit must be between 1 and 100.");
    return Math.min(limit, 100);
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
    const apply = process.argv.includes("--apply");
    if (apply && process.env.ENABLE_STATUS_B2_MIGRATION !== "true") {
        throw new Error("Set ENABLE_STATUS_B2_MIGRATION=true to confirm Status migration writes.");
    }

    const limit = parseLimit(process.argv.slice(2));
    await mongoose.connect(process.env.MONGO_URI);
    try {
        const filter = { media: { $type: "string", $regex: "^data:" } };
        const remaining = await Status.countDocuments(filter).maxTimeMS(10000);
        const report = {
            mode: apply ? "BOUNDED_STATUS_B2_MIGRATION" : "READ_ONLY_DRY_RUN",
            remainingDataUriStatuses: remaining,
            batchLimit: limit,
            migrated: 0,
            invalid: 0,
            conflicts: 0,
            failed: 0
        };

        if (!apply) {
            console.log(JSON.stringify(report, null, 2));
            return;
        }

        const records = await Status.find(filter)
            .select("_id media mediaType")
            .sort({ _id: 1 })
            .limit(limit)
            .maxTimeMS(10000)
            .lean();

        for (const record of records) {
            try {
                const result = await migrateStatusMediaRecord(record, { Status });
                if (result.status === "migrated") report.migrated++;
                else if (result.status === "invalid") {
                    report.invalid++;
                    console.error("STATUS B2 MIGRATION INVALID RECORD:", String(record._id));
                } else if (result.status === "conflict") report.conflicts++;
            } catch (error) {
                report.failed++;
                console.error("STATUS B2 MIGRATION FAILED:", String(record._id), error.message);
                break;
            }
        }

        report.remainingAfterBatch = await Status.countDocuments(filter).maxTimeMS(10000);
        console.log(JSON.stringify(report, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    main().catch(async error => {
        console.error("Status B2 migration stopped:", error.message);
        try { await mongoose.disconnect(); } catch (_) {}
        process.exitCode = 1;
    });
}

module.exports = { parseLimit };
