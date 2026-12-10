const router = require("express").Router();
const protect = require("../middleware/auth");
const controller = require("../controllers/verifiedBadgeController");

router.get("/status", protect, controller.getStatus);
router.post("/apply", protect, controller.submitApplication);
router.post("/payments/initialize", protect, controller.initializePayment);
router.post("/payments/verify", protect, controller.verifyPayment);
router.get("/admin/applications", protect, controller.listApplications);
router.patch("/admin/applications/:id", protect, controller.reviewApplication);

module.exports = router;
