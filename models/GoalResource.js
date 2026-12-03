const mongoose = require("mongoose");

const goalResourceSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  goal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Goal",
    required: true,
    index: true
  },
  contentType: {
    type: String,
    enum: ["post", "short"],
    required: true
  },
  contentId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  }
}, { timestamps: true });

goalResourceSchema.index({ owner: 1, goal: 1, contentType: 1, contentId: 1 }, { unique: true });

module.exports = mongoose.model("GoalResource", goalResourceSchema);
