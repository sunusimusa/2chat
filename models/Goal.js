const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  category: {
    type: String,
    required: true,
    enum: ["learn_skill", "grow_business", "learn_english", "become_creator", "fitness", "career", "personal_growth", "other"]
  },
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 80
  },
  description: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ""
  },
  status: {
    type: String,
    enum: ["active", "paused", "completed", "archived"],
    default: "active",
    index: true
  },
  visibility: {
    type: String,
    enum: ["private", "followers", "public"],
    default: "private"
  },
  targetDate: {
    type: Date,
    default: null
  },
  completedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

goalSchema.index({ owner: 1, status: 1, updatedAt: -1 });

module.exports = mongoose.model("Goal", goalSchema);
