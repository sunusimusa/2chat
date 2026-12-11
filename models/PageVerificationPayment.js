const mongoose = require("mongoose");

const pageVerificationPaymentSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    pageId: { type: mongoose.Schema.Types.ObjectId, ref: "Page", required: true, index: true },
    reference: { type: String, required: true, unique: true, index: true },
    amount: { type: Number, required: true, default: 3000 },
    currency: { type: String, required: true, default: "NGN" },
    provider: { type: String, enum: ["paystack"], default: "paystack" },
    status: { type: String, enum: ["pending", "processing", "paid", "failed"], default: "pending", index: true },
    authorizationUrl: { type: String, default: "" },
    transactionId: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    periodStartsAt: { type: Date, default: null },
    periodEndsAt: { type: Date, default: null },
    evidenceReason: { type: String, maxlength: 1000, default: "" },
    evidenceLinks: { type: [{ type: String, maxlength: 2048 }], default: [] }
}, { timestamps: true });

module.exports = mongoose.model("PageVerificationPayment", pageVerificationPaymentSchema);
