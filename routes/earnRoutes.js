const router = require("express").Router();
const protect = require("../middleware/auth");
const {
  getEarnSummary,
  claimDailyCheckIn,
  syncAutomaticTasks
} = require("../controllers/earnController");

router.use(protect);
router.get("/me", getEarnSummary);
router.post("/check-in", claimDailyCheckIn);
router.post("/sync-tasks", syncAutomaticTasks);

module.exports = router;
