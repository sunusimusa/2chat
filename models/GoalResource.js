const mongoose = require("mongoose");
const goalResourceSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  goal: { type: mongoose.Schema.Types.ObjectId, ref: "Goal", required: true, index: true },
  contentType: { type: String, enum: ["post", "short", "external"], required: true },
  contentId: { type: mongoose.Schema.Types.ObjectId },
  externalUrl: { type: String, trim: true, maxlength: 2048 },
  externalTitle: { type: String, trim: true, maxlength: 200 },
  externalSnippet: { type: String, trim: true, maxlength: 600 },
  externalDomain: { type: String, trim: true, maxlength: 253 }
}, { timestamps: true });
goalResourceSchema.index({ owner: 1, goal: 1, contentId: 1 }, { unique: true, partialFilterExpression: { contentType: "post" } });
goalResourceSchema.index({ owner: 1, goal: 1, contentId: 1 }, { unique: true, partialFilterExpression: { contentType: "short" } });
goalResourceSchema.index({ owner: 1, goal: 1, externalUrl: 1 }, { unique: true, partialFilterExpression: { contentType: "external" } });
module.exports = mongoose.model("GoalResource", goalResourceSchema);
