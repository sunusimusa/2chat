const router = require("express").Router();
const protect = require("../middleware/auth");
const {
  getEarnSummary,
  getEarnHistory,
  claimDailyCheckIn,
  syncAutomaticTasks
} = require("../controllers/earnController");

router.use(protect);
router.get("/me", getEarnSummary);
router.get("/history", getEarnHistory);
router.post("/check-in", claimDailyCheckIn);
router.post("/sync-tasks", syncAutomaticTasks);

module.exports = router;
