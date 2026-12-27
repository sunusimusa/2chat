const mongoose = require("mongoose");
const User = require("../models/User");
const AdminAuditLog = require("../models/AdminAuditLog");

function parsePage(value) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

function parseLimit(value) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100) : 25;
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.getAdminSession = async (req, res) => {
    return res.json({ success: true, admin: { id: String(req.admin._id), role: "admin" } });
};

exports.listAuditLogs = async (req, res) => {
    try {
        const page = parsePage(req.query.page);
        const limit = parseLimit(req.query.limit);
        const filter = {};
        if (req.query.action) filter.action = String(req.query.action).slice(0, 100);
        if (req.query.targetType) filter.targetType = String(req.query.targetType).slice(0, 50);
        if (req.query.actorId && mongoose.isValidObjectId(req.query.actorId)) filter.actorId = req.query.actorId;
        const [logs, total] = await Promise.all([
            AdminAuditLog.find(filter)
                .populate("actorId", "username firstName lastName")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            AdminAuditLog.countDocuments(filter)
        ]);
        return res.json({ success: true, logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error("ADMIN AUDIT LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load audit logs." });
    }
};

exports.listUsers = async (req, res) => {
    try {
        const page = parsePage(req.query.page);
        const limit = Math.min(parseLimit(req.query.limit), 50);
        const query = String(req.query.q || "").trim().slice(0, 60);
        const filter = {};
        if (query) {
            const safe = escapeRegex(query);
            filter.$or = [
                { username: { $regex: safe, $options: "i" } },
                { firstName: { $regex: safe, $options: "i" } },
                { lastName: { $regex: safe, $options: "i" } }
            ];
        }
        const [users, total] = await Promise.all([
            User.find(filter)
                .select("_id username firstName lastName avatar role isSuspended suspendedUntil createdAt verifiedBadgeStatus")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(filter)
        ]);
        return res.json({ success: true, users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error("ADMIN USER LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load users." });
    }
};

/**
 * Read-only inventory of legacy Cloudinary URLs for the media migration.
 * The route is protected by both JWT authentication and adminAuth.
 * Only model/field/count metadata is returned; media URLs are never exposed.
 */
exports.getCloudinaryMediaInventory = async (req, res) => {
    try {
        const { TARGETS, buildCloudinaryInventoryPipeline } = require("../scripts/audit-cloudinary-media");
        const results = [];
        let totalCloudinaryUrls = 0;

        for (const target of TARGETS) {
            const Model = mongoose.model(target.model);
            const [counts = {}] = await Model.aggregate(
                buildCloudinaryInventoryPipeline(target.fields)
            ).option({ maxTimeMS: 8000 });
            for (const field of target.fields) {
                const urls = Number(counts[field]?.[0]?.urls || 0);
                results.push({
                    collection: Model.collection.name,
                    model: target.model,
                    field,
                    urls
                });
                totalCloudinaryUrls += urls;
            }
        }

        res.set("Cache-Control", "no-store");
        return res.json({
            success: true,
            mode: "READ_ONLY_INVENTORY",
            generatedAt: new Date().toISOString(),
            totalCloudinaryUrls,
            results,
            safety: {
                databaseModified: false,
                b2UploadsPerformed: false,
                cloudinaryAssetsDeleted: false,
                mediaUrlsExposed: false
            }
        });
    } catch (error) {
        console.error("ADMIN CLOUDINARY INVENTORY ERROR:", error.message);
        return res.status(503).json({
            success: false,
            message: "Cloudinary media inventory is temporarily unavailable. No media was changed."
        });
    }
};




/**
 * Read-only B2 bucket connectivity preflight. No object is uploaded or changed.
 */
exports.getB2MigrationPreflight = async (req, res) => {
    try {
        const { verifyB2BucketAccess } = require("../config/backblaze");
        const result = await verifyB2BucketAccess();
        res.set("Cache-Control", "no-store");
        return res.json({
            success: true,
            mode: "READ_ONLY_B2_PREFLIGHT",
            reachable: true,
            bucket: result.bucket,
            region: result.region,
            safety: { objectsUploaded: false, objectsDeleted: false, databaseModified: false }
        });
    } catch (error) {
        console.error("ADMIN B2 PREFLIGHT ERROR:", error.message);
        return res.status(503).json({
            success: false,
            mode: "READ_ONLY_B2_PREFLIGHT",
            reachable: false,
            message: "Backblaze B2 bucket access could not be verified. No media was changed."
        });
    }
};


/**
 * Read-only, bounded preview of candidate records for a future migration batch.
 * Media URLs are deliberately omitted from the response.
 */
exports.getCloudinaryMigrationPreview = async (req, res) => {
    try {
        const { TARGETS } = require("../scripts/audit-cloudinary-media");
        const modelName = String(req.query.model || "");
        const field = String(req.query.field || "");
        const target = TARGETS.find(item => item.model === modelName && item.fields.includes(field));
        if (!target) {
            return res.status(400).json({ success: false, message: "Unsupported media collection or field." });
        }

        const requestedLimit = Number.parseInt(req.query.limit, 10);
        const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
            ? Math.min(requestedLimit, 10)
            : 5;
        const Model = mongoose.model(target.model);
        const filter = { [field]: { $regex: "cloudinary\\.com", $options: "i" } };
        const documents = await Model.find(filter)
            .select("_id " + field)
            .sort({ _id: 1 })
            .limit(limit)
            .maxTimeMS(5000)
            .lean();

        const candidates = documents.map(document => {
            const value = document[field];
            const values = Array.isArray(value) ? value : [value];
            return {
                id: String(document._id),
                field,
                matchingValues: values.filter(item =>
                    typeof item === "string" && /cloudinary\.com/i.test(item)
                ).length
            };
        });

        res.set("Cache-Control", "no-store");
        return res.json({
            success: true,
            mode: "READ_ONLY_MIGRATION_PREVIEW",
            model: target.model,
            field,
            limit,
            returned: candidates.length,
            candidates,
            safety: {
                databaseModified: false,
                b2UploadsPerformed: false,
                cloudinaryAssetsDeleted: false,
                mediaUrlsExposed: false
            }
        });
    } catch (error) {
        console.error("ADMIN CLOUDINARY PREVIEW ERROR:", error.message);
        return res.status(503).json({
            success: false,
            message: "Cloudinary migration preview is temporarily unavailable. No media was changed."
        });
    }
};


/**
 * Execute one explicitly confirmed, bounded migration batch.
 * Production execution is disabled unless the deployment owner sets
 * ENABLE_CLOUDINARY_B2_MIGRATION=true. The endpoint never deletes Cloudinary.
 */
exports.runCloudinaryMigrationBatch = async (req, res) => {
    if (process.env.ENABLE_CLOUDINARY_B2_MIGRATION !== "true") {
        return res.status(403).json({
            success: false,
            message: "Cloudinary migration execution is disabled. No media was changed."
        });
    }
    if (req.body?.confirmation !== "MIGRATE_2CHAT_MEDIA_BATCH") {
        return res.status(400).json({
            success: false,
            message: "Explicit batch confirmation is required. No media was changed."
        });
    }

    try {
        const { TARGETS } = require("../scripts/audit-cloudinary-media");
        const { migrateOneCloudinaryValue } = require("../services/cloudinaryB2MigrationRunner");
        const Ledger = require("../models/CloudinaryB2Migration");
        const modelName = String(req.body.model || "");
        const field = String(req.body.field || "");
        const target = TARGETS.find(item => item.model === modelName && item.fields.includes(field));
        if (!target) {
            return res.status(400).json({ success: false, message: "Unsupported media collection or field." });
        }

        const requestedLimit = Number.parseInt(req.body.limit, 10);
        const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
            ? Math.min(requestedLimit, 5) : 5;
        const Model = mongoose.model(target.model);
        const documents = await Model.find({
            [field]: { $regex: "cloudinary\\.com", $options: "i" }
        }).select("_id " + field).sort({ _id: 1 }).limit(limit).maxTimeMS(5000).lean();

        const candidates = [];
        for (const document of documents) {
            const value = document[field];
            if (Array.isArray(value)) {
                for (let index = 0; index < value.length && candidates.length < limit; index++) {
                    if (typeof value[index] === "string" && /cloudinary\.com/i.test(value[index])) {
                        candidates.push({ documentId: String(document._id), arrayIndex: index, sourceUrl: value[index] });
                    }
                }
            } else if (typeof value === "string" && /cloudinary\.com/i.test(value)) {
                candidates.push({ documentId: String(document._id), arrayIndex: -1, sourceUrl: value });
            }
            if (candidates.length >= limit) break;
        }

        const results = [];
        for (const candidate of candidates) {
            try {
                const result = await migrateOneCloudinaryValue({
                    Model, Ledger, model: target.model, field, ...candidate
                });
                results.push({ status: result.status });
                if (result.status === "locked") break;
            } catch (error) {
                console.error("CLOUDINARY B2 BATCH ITEM FAILED:", error.message);
                results.push({ status: "failed" });
                // Fail closed: stop this batch after the first item error.
                break;
            }
        }

        res.set("Cache-Control", "no-store");
        return res.json({
            success: true,
            mode: "BOUNDED_CLOUDINARY_B2_BATCH",
            model: target.model,
            field,
            requested: limit,
            processed: results.length,
            results,
            safety: {
                maximumItemsPerRequest: 5,
                stoppedOnFirstFailure: true,
                compareAndSetProtected: true,
                b2HeadVerificationRequired: true,
                cloudinaryAssetsDeleted: false
            }
        });
    } catch (error) {
        console.error("CLOUDINARY B2 BATCH ERROR:", error.message);
        return res.status(503).json({
            success: false,
            message: "Migration batch could not be completed. Check the migration ledger before retrying."
        });
    }
};


/**
 * Read-only migration ledger diagnostics. Never exposes source URLs, hashes or B2 keys.
 */
exports.getCloudinaryMigrationLedgerStatus = async (req, res) => {
    try {
        const Ledger = require("../models/CloudinaryB2Migration");
        const [counts, recent] = await Promise.all([
            Ledger.aggregate([
                { $group: { _id: { status: "$status", lastErrorCode: "$lastErrorCode" }, count: { $sum: 1 } } },
                { $sort: { "_id.status": 1, "_id.lastErrorCode": 1 } }
            ]).option({ maxTimeMS: 5000 }),
            Ledger.find({ status: { $in: ["failed", "stale", "processing"] } })
                .select("model field status stage attempts lastErrorCode updatedAt")
                .sort({ updatedAt: -1, _id: -1 })
                .limit(20)
                .maxTimeMS(5000)
                .lean()
        ]);
        res.set("Cache-Control", "no-store");
        return res.json({
            success: true,
            mode: "READ_ONLY_CLOUDINARY_MIGRATION_LEDGER",
            counts: counts.map(item => ({
                status: item._id.status,
                lastErrorCode: item._id.lastErrorCode || "",
                count: item.count
            })),
            recent: recent.map(item => ({
                model: item.model,
                field: item.field,
                status: item.status,
                stage: item.stage,
                attempts: item.attempts,
                lastErrorCode: item.lastErrorCode || "",
                updatedAt: item.updatedAt
            })),
            safety: {
                databaseModified: false,
                b2ObjectsChanged: false,
                cloudinaryAssetsDeleted: false,
                sourceUrlsExposed: false,
                sourceHashesExposed: false,
                b2KeysExposed: false
            }
        });
    } catch (error) {
        console.error("ADMIN CLOUDINARY LEDGER STATUS ERROR:", error.message);
        return res.status(503).json({
            success: false,
            message: "Migration ledger status is temporarily unavailable. No media was changed."
        });
    }
};
