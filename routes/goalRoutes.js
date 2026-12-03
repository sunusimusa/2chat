const router = require("express").Router();
const protect = require("../middleware/auth");
const {
  listMyGoals, createGoal, updateGoal, deleteGoal, addMilestone, toggleMilestone, discoverGoalContent, saveGoalResource, listGoalResources, deleteGoalResource
} = require("../controllers/goalController");

router.use(protect);
router.get("/", listMyGoals);
router.post("/", createGoal);
router.get("/:goalId/discover", discoverGoalContent);
router.get("/:goalId/resources", listGoalResources);
router.post("/:goalId/resources", saveGoalResource);
router.delete("/:goalId/resources/:resourceId", deleteGoalResource);
router.patch("/:goalId", updateGoal);
router.delete("/:goalId", deleteGoal);
router.post("/:goalId/milestones", addMilestone);
router.patch("/:goalId/milestones/:milestoneId/toggle", toggleMilestone);

module.exports = router;
