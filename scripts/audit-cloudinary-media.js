/**
 * Read-only inventory of legacy Cloudinary media in the 2Chat collections
 * covered by the Backblaze migration.
 *
 * Run: node scripts/audit-cloudinary-media.js
 * Requires: MONGO_URI
 * This script never updates or deletes database records or Cloudinary assets.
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

async function countCloudinaryValues(Model, field) {
    const match = { [field]: { $regex: "cloudinary\\.com", $options: "i" } };
    const [result] = await Model.aggregate([
        { $match: match },
        { $count: "documents" }
    ]);
    return result?.documents || 0;
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is required. Set it in the backend environment; do not paste credentials into source code.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const report = [];
    let total = 0;

    try {
        for (const target of TARGETS) {
            const Model = mongoose.model(target.model);
            for (const field of target.fields) {
                const documents = await countCloudinaryValues(Model, field);
                report.push({ collection: Model.collection.name, model: target.model, field, documents });
                total += documents;
            }
        }

        console.log(JSON.stringify({
            mode: "READ_ONLY_INVENTORY",
            generatedAt: new Date().toISOString(),
            totalDocumentFieldMatches: total,
            note: "Counts matching documents per field, not individual URLs inside arrays. No database or Cloudinary changes were made.",
            results: report
        }, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

main().catch(async error => {
    console.error("Cloudinary media inventory failed:", error.message);
    try { await mongoose.disconnect(); } catch (_) {}
    process.exitCode = 1;
});
