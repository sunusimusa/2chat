const mongoose = require("mongoose");

const dailySchema = new mongoose.Schema({
    dateKey: { type: String, required: true },
    postClaimed: { type: Boolean, default: false },
    shortsClaimed: { type: Boolean, default: false },
    shareClaimed: { type: Boolean, default: false },
    dailyCompletedAt: { type: Date, default: null },
    weeklyBonusCredited: { type: Boolean, default: false }
}, { _id: false });

const claimSchema = new mongoose.Schema({
    type: { type: String, enum: ["data_1gb"], required: true },
    amountMB: { type: Number, required: true },
    status: {
        type: String,
        enum: ["locked", "pending_api", "processing", "sent", "failed"],
        default: "pending_api"
    },
    requestedAt: { type: Date, default: Date.now },
    transactionReference: { type: String, default: "" }
}, { timestamps: true });

const walletSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
        index: true
    },
    balanceMB: { type: Number, default: 0, min: 0 },
    lifetimeEarnedMB: { type: Number, default: 0, min: 0 },
    dailyRecords: { type: [dailySchema], default: [] },
    shareEvents: [{
        contentType: { type: String, enum: ["post"], required: true },
        contentId: { type: mongoose.Schema.Types.ObjectId, required: true },
        dateKey: { type: String, required: true },
        createdAt: { type: Date, default: Date.now }
    }],
    claims: { type: [claimSchema], default: [] }
}, { timestamps: true });

walletSchema.index({ "dailyRecords.dateKey": 1 });
walletSchema.index({ "shareEvents.dateKey": 1 });

module.exports = mongoose.model("DataRewardWallet", walletSchema);
