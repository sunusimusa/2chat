const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { searchGoalExternal } = require("../controllers/goalExternalSearchController");

const externalSearchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many external searches. Please try again later." }
});
const protect = require("../middleware/auth");
const {
  listMyGoals, createGoal, updateGoal, deleteGoal, addMilestone, toggleMilestone, discoverGoalContent, saveGoalResource, listGoalResources, deleteGoalResource
} = require("../controllers/goalController");

router.use(protect);
router.get("/", listMyGoals);
router.post("/", createGoal);
router.get("/:goalId/discover", discoverGoalContent);
router.post("/:goalId/external-search", externalSearchLimiter, searchGoalExternal);
router.get("/:goalId/resources", listGoalResources);
router.post("/:goalId/resources", saveGoalResource);
router.delete("/:goalId/resources/:resourceId", deleteGoalResource);
router.patch("/:goalId", updateGoal);
router.delete("/:goalId", deleteGoal);
router.post("/:goalId/milestones", addMilestone);
router.patch("/:goalId/milestones/:milestoneId/toggle", toggleMilestone);

module.exports = router;
