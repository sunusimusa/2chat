const mongoose = require("mongoose");

const earnLedgerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: {
    type: String,
    enum: ["daily_checkin", "community_post", "community_short", "qualified_referral", "rewarded_ad", "profile_completion", "daily_quiz", "reversal"],
    required: true,
    index: true
  },
  points: {
    type: Number,
    required: true,
    validate: {
      validator(value) {
        if (!Number.isFinite(value) || value === 0) return false;
        return this.type === "reversal" ? value < 0 : value > 0;
      },
      message: "Earn ledger entries must be positive awards or negative reversals."
    }
  },
  idempotencyKey: { type: String, required: true, unique: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

earnLedgerSchema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("EarnLedger", earnLedgerSchema);
