const mongoose = require("mongoose");

const userSkillProgressSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  skillId: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["active", "paused", "completed"], default: "active", index: true },
  completedLessonIds: { type: [String], default: [] },
  completedTaskIds: { type: [String], default: [] },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null }
}, { timestamps: true });

userSkillProgressSchema.index({ userId: 1, skillId: 1 }, { unique: true });
userSkillProgressSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model("UserSkillProgress", userSkillProgressSchema);
