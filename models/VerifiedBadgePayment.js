const mongoose = require("mongoose");

const verifiedBadgePaymentSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reference: { type: String, required: true, unique: true, index: true },
    amount: { type: Number, required: true, default: 1500 },
    currency: { type: String, required: true, default: "NGN" },
    provider: { type: String, enum: ["paystack"], default: "paystack" },
    status: { type: String, enum: ["pending", "processing", "paid", "failed"], default: "pending", index: true },
    authorizationUrl: { type: String, default: "" },
    transactionId: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    periodStartsAt: { type: Date, default: null },
    periodEndsAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model("VerifiedBadgePayment", verifiedBadgePaymentSchema);
