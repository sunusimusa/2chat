const mongoose = require("mongoose");
const earnQuizAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  day: { type: String, required: true },
  questionId: { type: String, required: true },
  optionId: { type: String, required: true },
  isCorrect: { type: Boolean, required: true }
}, { timestamps: true });
earnQuizAttemptSchema.index({ userId: 1, day: 1 }, { unique: true });
module.exports = mongoose.model("EarnQuizAttempt", earnQuizAttemptSchema);
