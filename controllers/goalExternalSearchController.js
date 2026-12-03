"use strict";

const mongoose = require("mongoose");
const Goal = require("../models/Goal");
const { searchTavily } = require("../services/goalExternalSearch");

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

exports.searchGoalExternal = async (req, res) => {
  try {
    const goalId = req.params.goalId;
    if (!mongoose.Types.ObjectId.isValid(goalId)) {
      return fail(res, 400, "Invalid goal ID.");
    }
    const goal = await Goal.findOne({ _id: goalId, owner: req.user._id }).select("_id");
    if (!goal) return fail(res, 404, "Goal not found.");

    // Explicit, per-request consent is mandatory. The server never silently
    // forwards the Goal title, description, milestones, or account details.
    if (!req.body || req.body.consent !== true) {
      return fail(res, 403, "Confirm that you want to send this search query to the external search provider.");
    }
    if (typeof req.body.query !== "string" || req.body.query.length > 1000) {
      return fail(res, 400, "Enter a valid search query.");
    }

    const data = await searchTavily(req.body.query);
    return res.json({ success: true, ...data });
  } catch (error) {
    const knownErrors = {
      SEARCH_NOT_CONFIGURED: 503,
      SEARCH_UNAVAILABLE: 503,
      INVALID_QUERY: 400,
      SEARCH_RATE_LIMITED: 429,
      SEARCH_PROVIDER_ERROR: 502,
      SEARCH_TIMEOUT: 504
    };
    const status = knownErrors[error.code] || 500;
    if (status === 500) console.error("GOAL EXTERNAL SEARCH ERROR:", error.message);
    return fail(res, status, error.message || "Unable to search external sources.");
  }
};
