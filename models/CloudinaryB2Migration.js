const mongoose = require("mongoose");

const cloudinaryB2MigrationSchema = new mongoose.Schema({
    model: { type: String, required: true, enum: ["User", "Post", "Message", "Group", "GroupMessage", "Page", "PagePost", "Status", "ShortVideo"] },
    documentId: { type: mongoose.Schema.Types.ObjectId, required: true },
    field: { type: String, required: true, maxlength: 40 },
    arrayIndex: { type: Number, default: -1, min: -1 },
    sourceHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    stage: { type: String, enum: ["pending", "uploaded", "verified", "updated"], default: "pending" },
    status: {
        type: String,
        enum: ["pending", "processing", "uploaded", "verified", "updated", "failed", "stale"],
        default: "pending",
        index: true
    },
    b2Key: { type: String, default: "", maxlength: 1024 },
    bytes: { type: Number, default: 0, min: 0 },
    contentType: { type: String, default: "", maxlength: 100 },
    sha256: { type: String, default: "", match: /^(?:[a-f0-9]{64})?$/ },
    attempts: { type: Number, default: 0, min: 0 },
    leaseExpiresAt: { type: Date, default: null, index: true },
    lastErrorCode: { type: String, default: "", maxlength: 80 },
    completedAt: { type: Date, default: null }
}, { timestamps: true });

cloudinaryB2MigrationSchema.index(
    { model: 1, documentId: 1, field: 1, arrayIndex: 1, sourceHash: 1 },
    { unique: true }
);
cloudinaryB2MigrationSchema.index({ status: 1, updatedAt: 1 });

module.exports = mongoose.model("CloudinaryB2Migration", cloudinaryB2MigrationSchema);
