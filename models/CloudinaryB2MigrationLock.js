const mongoose = require("mongoose");

const cloudinaryB2MigrationLockSchema = new mongoose.Schema({
    _id: { type: String, default: "cloudinary-to-b2", immutable: true },
    ownerToken: { type: String, default: null },
    leaseExpiresAt: { type: Date, default: null, index: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("CloudinaryB2MigrationLock", cloudinaryB2MigrationLockSchema);
