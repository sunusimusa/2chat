"use strict";
const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["pending", "accepted", "declined", "removed"], default: "pending", index: true },
  respondedAt: { type: Date, default: null }
}, { timestamps: true });
schema.index({ requester: 1, recipient: 1, status: 1 });
schema.pre("validate", function(next) {
  if (String(this.requester) === String(this.recipient)) this.invalidate("recipient", "You cannot connect with yourself.");
  next();
});
module.exports = mongoose.model("ProfessionalConnection", schema);
