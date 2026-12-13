const router = require("express").Router();
const protect = require("../middleware/auth");
const {
    getRewardsStatus,
    claimOneGB
} = require("../controllers/dataRewardController");

router.get("/status", protect, getRewardsStatus);
router.post("/claim-1gb", protect, claimOneGB);

module.exports = router;
