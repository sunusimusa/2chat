const mongoose = require("mongoose");

const intentCardSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  headline: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
  need: { type: String, required: true, trim: true, minlength: 5, maxlength: 500 },
  offer: { type: String, trim: true, maxlength: 500, default: "" },
  category: {
    type: String, required: true,
    enum: ["technology", "business", "education", "career", "creator", "health", "personal_growth", "other"]
  },
  collaborationMode: {
    type: String, required: true,
    enum: ["learn_together", "mentor", "project_partner", "give_help", "service"]
  },
  languages: { type: [String], default: [], validate: value => value.length <= 8 },
  region: { type: String, trim: true, maxlength: 80, default: "" },
  availability: { type: String, enum: ["flexible", "weekdays", "weekends", "evenings", "not_specified"], default: "not_specified" },
  visibility: { type: String, enum: ["private", "public", "followers"], default: "private", index: true },
  status: { type: String, enum: ["active", "paused"], default: "active", index: true },
  expiresAt: { type: Date, default: null, index: true }
}, { timestamps: true });

intentCardSchema.index({ status: 1, visibility: 1, category: 1, updatedAt: -1 });
intentCardSchema.index({ owner: 1, status: 1, updatedAt: -1 });

module.exports = mongoose.model("IntentCard", intentCardSchema);
