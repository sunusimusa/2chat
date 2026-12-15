const mongoose = require("mongoose");

const connectionRequestSchema = new mongoose.Schema({
  intentCard: { type: mongoose.Schema.Types.ObjectId, ref: "IntentCard", required: true, index: true },
  requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  message: { type: String, trim: true, maxlength: 300, default: "" },
  status: { type: String, enum: ["pending", "accepted", "declined", "cancelled"], default: "pending", index: true },
  respondedAt: { type: Date, default: null }
}, { timestamps: true });

connectionRequestSchema.index(
  { requester: 1, intentCard: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);
connectionRequestSchema.index({ recipient: 1, status: 1, createdAt: -1 });
connectionRequestSchema.index({ requester: 1, status: 1, createdAt: -1 });

connectionRequestSchema.pre("validate", function validateDistinctMembers(next) {
  if (String(this.requester) === String(this.recipient)) {
    this.invalidate("recipient", "You cannot send a connection request to yourself.");
  }
  next();
});

module.exports = mongoose.model("ConnectionRequest", connectionRequestSchema);
