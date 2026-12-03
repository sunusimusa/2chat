const mongoose = require("mongoose");

const goalMilestoneSchema = new mongoose.Schema({
  goal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Goal",
    required: true,
    index: true
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120
  },
  description: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ""
  },
  order: {
    type: Number,
    min: 0,
    default: 0
  },
  completedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

goalMilestoneSchema.index({ goal: 1, order: 1 });
goalMilestoneSchema.index({ owner: 1, goal: 1 });

module.exports = mongoose.model("GoalMilestone", goalMilestoneSchema);
