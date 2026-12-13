const mongoose = require("mongoose");

const referralSchema = new mongoose.Schema({
  inviterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  inviteeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true
  },
  referralCode: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    index: true
  },
  status: {
    type: String,
    enum: ["pending", "qualified", "rejected"],
    default: "pending",
    index: true
  },
  qualifiedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: "", maxlength: 300 }
}, { timestamps: true });

referralSchema.index({ inviterId: 1, createdAt: -1 });

module.exports = mongoose.model("Referral", referralSchema);
