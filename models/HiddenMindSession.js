"use strict";
const mongoose = require("mongoose");

const hiddenMindSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  guestId: { type: String, default: null, index: true },
  guestName: { type: String, default: "GUEST", maxlength: 16 },
  currentBox: { type: Number, min: 1, max: 31, default: 1 },
  failures: { type: Number, min: 0, max: 3, default: 0 },
  blockedUntil: { type: Date, default: null },
  score: { type: Number, min: 0, default: 0 },
  completedBoxes: { type: [Number], default: [] },
  challenge: {
    id: String,
    box: Number,
    faceNumber: Number,
    lockNumber: Number,
    expression: String,
    answer: Number,
    choices: [Number],
    requiresTypedAnswer: { type: Boolean, default: false },
    rotationSequence: [String],
    clues: [{ side: String, direction: String, mark: String }],
    issuedAt: Date
  },
  shares: [{ shareId: String, box: Number, points: Number, completedAt: Date }],
  lastResult: {
    box: Number,
    points: Number,
    completedAt: Date,
    shareId: String
  },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), index: { expires: 0 } }
}, { timestamps: true });

hiddenMindSessionSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } });
hiddenMindSessionSchema.index({ guestId: 1 }, { unique: true, partialFilterExpression: { guestId: { $type: "string" } } });

module.exports = mongoose.models.HiddenMindSession || mongoose.model("HiddenMindSession", hiddenMindSessionSchema);
