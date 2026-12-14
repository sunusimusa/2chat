const router = require("express").Router();
const protect = require("../middleware/auth");
const {
  getEarnSummary,
  getEarnHistory,
  claimDailyCheckIn,
  syncAutomaticTasks,
  getDailyQuiz,
  submitDailyQuiz
} = require("../controllers/earnController");

router.use(protect);
router.get("/me", getEarnSummary);
router.get("/history", getEarnHistory);
router.post("/check-in", claimDailyCheckIn);
router.post("/sync-tasks", syncAutomaticTasks);
router.get("/quiz/today", getDailyQuiz);
router.post("/quiz/answer", submitDailyQuiz);

module.exports = router;
