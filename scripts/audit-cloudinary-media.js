/**
 * Read-only inventory of legacy Cloudinary media in collections covered by
 * the Backblaze migration. Counts individual URLs, including array entries.
 *
 * Run: node scripts/audit-cloudinary-media.js
 * Requires: MONGO_URI
 * This script never updates database records or Cloudinary assets.
 */
require("dotenv").config();

const mongoose = require("mongoose");

require("../models/Post");
require("../models/Message");
require("../models/Group");
require("../models/GroupMessage");
require("../models/Page");
require("../models/PagePost");

const TARGETS = [
    { model: "Post", fields: ["image", "images", "video"] },
    { model: "Message", fields: ["image", "images", "voice", "replyImage", "replyVoice"] },
    { model: "Group", fields: ["avatar", "cover"] },
    { model: "GroupMessage", fields: ["image", "voice", "replyImage"] },
    { model: "Page", fields: ["avatar", "cover"] },
    { model: "PagePost", fields: ["mediaUrl"] }
];

function buildCloudinaryCountPipeline(field) {
    if (typeof field !== "string" || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(field)) {
        throw new Error("Invalid media field name.");
    }
    return [
        {
            $project: {
                values: {
                    $cond: [
                        { $isArray: "$" + field },
                        "$" + field,
                        ["$" + field]
                    ]
                }
            }
        },
        { $unwind: "$values" },
        {
            $match: {
                values: {
                    $type: "string",
                    $regex: "cloudinary\\.com",
                    $options: "i"
                }
            }
        },
        { $count: "urls" }
    ];
}

async function countCloudinaryUrls(Model, field) {
    const [result] = await Model.aggregate(buildCloudinaryCountPipeline(field));
    return result?.urls || 0;
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required. Set it in the backend environment; do not paste credentials into source code.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const report = [];
    let totalUrls = 0;

    try {
        for (const target of TARGETS) {
            const Model = mongoose.model(target.model);
            for (const field of target.fields) {
                const urls = await countCloudinaryUrls(Model, field);
                report.push({
                    collection: Model.collection.name,
                    model: target.model,
                    field,
                    urls
                });
                totalUrls += urls;
            }
        }

        console.log(JSON.stringify({
            mode: "READ_ONLY_INVENTORY",
            generatedAt: new Date().toISOString(),
            totalCloudinaryUrls: totalUrls,
            note: "Counts individual Cloudinary URL values, including entries in arrays. No database records, B2 objects, or Cloudinary assets were changed.",
            results: report
        }, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) main().catch(async error => {
    console.error("Cloudinary media inventory failed:", error.message);
    try { await mongoose.disconnect(); } catch (_) {}
    process.exitCode = 1;
});
\nmodule.exports = { TARGETS, buildCloudinaryCountPipeline };\n