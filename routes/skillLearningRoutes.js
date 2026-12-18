const router = require("express").Router();
const protect = require("../middleware/auth");
const { listSkills, getSkill, startSkill, updateProgress, listMyProgress } = require("../controllers/skillLearningController");

router.use(protect);
router.get("/catalog", listSkills);
router.get("/me", listMyProgress);
router.get("/:skillId", getSkill);
router.post("/:skillId/start", startSkill);
router.patch("/progress/:progressId", updateProgress);

module.exports = router;
