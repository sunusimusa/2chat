const router = require("express").Router();
const protect = require("../middleware/auth");
const { getStatus, claim } = require("../controllers/welcomeBonusController");

router.get("/status", protect, getStatus);
router.post("/claim", protect, claim);

module.exports = router;
