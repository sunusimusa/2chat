const router = require("express").Router();
const protect = require("../middleware/auth");
const {
    getRewardsStatus,
    recordPostShare,
    claimDailyBox,
    claimWeeklyBonus,
    claimOneGB
} = require("../controllers/dataRewardController");

router.get("/status", protect, getRewardsStatus);
router.post("/share", protect, recordPostShare);
router.post("/claim-box", protect, claimDailyBox);
router.post("/claim-weekly", protect, claimWeeklyBonus);
router.post("/claim-1gb", protect, claimOneGB);

module.exports = router;
