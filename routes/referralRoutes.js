const router = require("express").Router();
const protect = require("../middleware/auth");
const { getMyReferrals } = require("../controllers/referralController");

router.get("/me", protect, getMyReferrals);

module.exports = router;
