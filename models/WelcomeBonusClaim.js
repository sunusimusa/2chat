const mongoose = require("mongoose");

const claimSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    phoneNumber: { type: String, required: true },
    network: { type: String, enum: ["MTN", "Airtel", "Glo", "9mobile"], required: true },
    amountMB: { type: Number, default: 500, immutable: true },
    status: { type: String, enum: ["pending_api", "processing", "sent", "failed"], default: "pending_api" },
    transactionReference: { type: String, default: "" }
}, { timestamps: true });

claimSchema.index({ userId: 1 }, { unique: true });
module.exports = mongoose.model("WelcomeBonusClaim", claimSchema);
