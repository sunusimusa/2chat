const mongoose = require("mongoose");

const verifiedBadgeApplicationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
        index: true
    },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    publicLinks: { type: [String], default: [], validate: v => v.length <= 5 },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
        index: true
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: "", maxlength: 500 }
}, { timestamps: true });

module.exports = mongoose.model("VerifiedBadgeApplication", verifiedBadgeApplicationSchema);
