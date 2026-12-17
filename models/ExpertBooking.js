"use strict";

const mongoose = require("mongoose");

const expertBookingSchema = new mongoose.Schema({
  learner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  expert: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  expertProfile: { type: mongoose.Schema.Types.ObjectId, ref: "ExpertProfile", required: true, index: true },
  serviceTitle: { type: String, required: true, trim: true, maxlength: 100 },
  serviceMode: { type: String, enum: ["free", "paid"], required: true },
  sessionMode: { type: String, enum: ["chat", "voice", "video"], required: true },
  scheduledAt: { type: Date, required: true, index: true },
  durationMinutes: { type: Number, enum: [60], default: 60, required: true },
  activeSlotKey: { type: String, default: undefined },
  learnerMessage: { type: String, trim: true, maxlength: 1000, default: "" },
  expertResponse: { type: String, trim: true, maxlength: 1000, default: "" },

  // Immutable server-side price snapshot. Client input is never trusted.
  amount: { type: Number, min: 0, required: true },
  currency: { type: String, enum: ["NGN"], default: "NGN", required: true },

  status: {
    type: String,
    enum: [
      "requested", "accepted", "declined", "payment_pending", "confirmed",
      "in_progress", "completed", "cancelled", "refund_requested",
      "refund_processing", "refund_attention", "refund_failed", "refunded", "refund_rejected"
    ],
    default: "requested",
    index: true
  },

  payment: {
    provider: { type: String, enum: ["paystack"], default: "paystack" },
    initializingAt: { type: Date, default: null },
    reference: { type: String, default: undefined, unique: true, sparse: true, index: true },
    transactionId: { type: String, default: null },
    paidAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
    authorizationUrl: { type: String, default: null },
    refundedAt: { type: Date, default: null },
    refundReference: { type: String, default: null },
    refundStatus: { type: String, enum: ["pending", "processing", "needs-attention", "failed", "processed"], default: null }
  },

  cancellation: {
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reason: { type: String, trim: true, maxlength: 500, default: "" },
    requestedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: "" }
  }
}, { timestamps: true });

expertBookingSchema.index({ learner: 1, createdAt: -1 });
expertBookingSchema.index({ expert: 1, status: 1, scheduledAt: 1 });
expertBookingSchema.index({ activeSlotKey: 1 }, { unique: true, partialFilterExpression: { activeSlotKey: { $exists: true } } });
expertBookingSchema.pre("validate", function() {
  if (String(this.learner) === String(this.expert)) {
    this.invalidate("expert", "You cannot book your own expert service.");
  }
  if (this.serviceMode === "free" && this.amount !== 0) {
    this.invalidate("amount", "Free bookings must have a zero amount.");
  }
  if (this.serviceMode === "paid" && this.amount <= 0) {
    this.invalidate("amount", "Paid bookings must have a positive amount.");
  }
});

module.exports = mongoose.model("ExpertBooking", expertBookingSchema);
