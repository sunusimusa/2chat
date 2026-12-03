const mongoose = require("mongoose");
const Goal = require("../models/Goal");
const GoalMilestone = require("../models/GoalMilestone");

const CATEGORIES = new Set([
  "learn_skill", "grow_business", "learn_english", "become_creator",
  "fitness", "career", "personal_growth", "other"
]);

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function validObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

exports.listMyGoals = async (req, res) => {
  try {
    const goals = await Goal.find({ owner: req.user._id })
      .sort({ status: 1, updatedAt: -1 })
      .lean();

    const ids = goals.map(goal => goal._id);
    const milestones = ids.length
      ? await GoalMilestone.find({ goal: { $in: ids }, owner: req.user._id })
          .sort({ order: 1, createdAt: 1 }).lean()
      : [];

    const byGoal = new Map();
    for (const milestone of milestones) {
      const key = String(milestone.goal);
      if (!byGoal.has(key)) byGoal.set(key, []);
      byGoal.get(key).push(milestone);
    }

    return res.json({
      success: true,
      goals: goals.map(goal => {
        const items = byGoal.get(String(goal._id)) || [];
        const completed = items.filter(item => Boolean(item.completedAt)).length;
        return {
          ...goal,
          milestones: items,
          progress: items.length ? Math.round((completed / items.length) * 100) : 0,
          completedMilestones: completed,
          totalMilestones: items.length
        };
      })
    });
  } catch (error) {
    console.error("GOALS LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load your goals.");
  }
};

exports.createGoal = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return fail(res, 400, "Invalid request body.");
    }
    const category = String(req.body.category || "");
    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim();
    const visibility = String(req.body.visibility || "private");

    if (!CATEGORIES.has(category)) return fail(res, 400, "Choose a valid goal category.");
    if (title.length < 3 || title.length > 80) return fail(res, 400, "Goal title must be between 3 and 80 characters.");
    if (description.length > 500) return fail(res, 400, "Goal description is too long.");
    if (!["private", "followers", "public"].includes(visibility)) return fail(res, 400, "Choose a valid visibility.");

    let targetDate = null;
    if (req.body.targetDate) {
      targetDate = new Date(req.body.targetDate);
      if (Number.isNaN(targetDate.getTime())) return fail(res, 400, "Target date is invalid.");
    }

    // Count first, then rely on an atomic per-owner cap check before create.
    const existingActive = await Goal.countDocuments({
      owner: req.user._id,
      status: { $in: ["active", "paused"] }
    });
    if (existingActive >= 5) return fail(res, 409, "You can have up to 5 active or paused goals at a time.");

    const goal = await Goal.create({
      owner: req.user._id, category, title, description, visibility, targetDate
    });

    return res.status(201).json({ success: true, goal });
  } catch (error) {
    console.error("GOAL CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to create this goal.");
  }
};

exports.updateGoal = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");

    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");

    const allowed = ["title", "description", "category", "visibility", "targetDate", "status"];
    for (const key of allowed) {
      if (!Object.prototype.hasOwnProperty.call(req.body, key)) continue;
      const value = req.body[key];

      if (key === "title") {
        const title = String(value || "").trim();
        if (title.length < 3 || title.length > 80) return fail(res, 400, "Goal title must be between 3 and 80 characters.");
        goal.title = title;
      } else if (key === "description") {
        const description = String(value || "").trim();
        if (description.length > 500) return fail(res, 400, "Goal description is too long.");
        goal.description = description;
      } else if (key === "category") {
        if (!CATEGORIES.has(value)) return fail(res, 400, "Choose a valid goal category.");
        goal.category = value;
      } else if (key === "visibility") {
        if (!["private", "followers", "public"].includes(value)) return fail(res, 400, "Choose a valid visibility.");
        goal.visibility = value;
      } else if (key === "status") {
        if (!["active", "paused", "completed", "archived"].includes(value)) return fail(res, 400, "Choose a valid goal status.");
        if (value === "active" && goal.status !== "active") {
          const count = await Goal.countDocuments({ owner: req.user._id, status: { $in: ["active", "paused"] }, _id: { $ne: goal._id } });
          if (count >= 5) return fail(res, 409, "You can have up to 5 active or paused goals at a time.");
        }
        goal.status = value;
        goal.completedAt = value === "completed" ? new Date() : null;
      } else if (key === "targetDate") {
        if (value === null || value === "") goal.targetDate = null;
        else {
          const date = new Date(value);
          if (Number.isNaN(date.getTime())) return fail(res, 400, "Target date is invalid.");
          goal.targetDate = date;
        }
      }
    }

    await goal.save();
    return res.json({ success: true, goal });
  } catch (error) {
    console.error("GOAL UPDATE ERROR:", error.message);
    return fail(res, 500, "Unable to update this goal.");
  }
};

exports.deleteGoal = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const goal = await Goal.findOneAndDelete({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    await GoalMilestone.deleteMany({ goal: goal._id, owner: req.user._id });
    return res.json({ success: true, message: "Goal deleted." });
  } catch (error) {
    console.error("GOAL DELETE ERROR:", error.message);
    return fail(res, 500, "Unable to delete this goal.");
  }
};

exports.addMilestone = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim();
    if (title.length < 2 || title.length > 120) return fail(res, 400, "Milestone title must be between 2 and 120 characters.");
    if (description.length > 300) return fail(res, 400, "Milestone description is too long.");

    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    if (goal.status === "completed" || goal.status === "archived") return fail(res, 409, "You cannot add milestones to a completed or archived goal.");

    const count = await GoalMilestone.countDocuments({ goal: goal._id, owner: req.user._id });
    if (count >= 30) return fail(res, 409, "A goal can have up to 30 milestones.");

    const milestone = await GoalMilestone.create({
      goal: goal._id, owner: req.user._id, title, description, order: count
    });
    return res.status(201).json({ success: true, milestone });
  } catch (error) {
    console.error("GOAL MILESTONE CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to add this milestone.");
  }
};

exports.toggleMilestone = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId) || !validObjectId(req.params.milestoneId)) return fail(res, 400, "Invalid goal or milestone ID.");
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    if (goal.status === "completed" || goal.status === "archived") return fail(res, 409, "This goal is not editable.");

    const milestone = await GoalMilestone.findOne({
      _id: req.params.milestoneId, goal: goal._id, owner: req.user._id
    });
    if (!milestone) return fail(res, 404, "Milestone not found.");

    milestone.completedAt = milestone.completedAt ? null : new Date();
    await milestone.save();
    return res.json({ success: true, milestone });
  } catch (error) {
    console.error("GOAL MILESTONE UPDATE ERROR:", error.message);
    return fail(res, 500, "Unable to update this milestone.");
  }
};
