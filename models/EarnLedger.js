const mongoose = require("mongoose");

const earnLedgerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: {
    type: String,
    enum: ["daily_checkin", "community_post", "community_short", "qualified_referral", "rewarded_ad", "reversal"],
    required: true,
    index: true
  },
  points: { type: Number, required: true, min: 1 },
  idempotencyKey: { type: String, required: true, unique: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

earnLedgerSchema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("EarnLedger", earnLedgerSchema);
