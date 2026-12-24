const mongoose = require("mongoose");

const welcomeCoinBonusClaimSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  coins: { type: Number, required: true, default: 1000, immutable: true },
  type: { type: String, enum: ["new_user_welcome"], default: "new_user_welcome", immutable: true }
}, { timestamps: true });

welcomeCoinBonusClaimSchema.index({ userId: 1 }, { unique: true });
module.exports = mongoose.model("WelcomeCoinBonusClaim", welcomeCoinBonusClaimSchema);
