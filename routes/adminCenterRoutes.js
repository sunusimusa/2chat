const router = require("express").Router();
const protect = require("../middleware/auth");
const adminAuth = require("../middleware/adminAuth");
const controller = require("../controllers/adminCenterController");

router.use(protect, adminAuth);
router.get("/session", controller.getAdminSession);
router.get("/media/b2-preflight", controller.getB2MigrationPreflight);
router.get("/media/cloudinary-inventory", controller.getCloudinaryMediaInventory);
router.get("/media/cloudinary-ledger-status", controller.getCloudinaryMigrationLedgerStatus);
router.get("/media/cloudinary-preview", controller.getCloudinaryMigrationPreview);
router.post("/media/cloudinary-migrate-batch", controller.runCloudinaryMigrationBatch);
router.get("/audit-logs", controller.listAuditLogs);
router.get("/users", controller.listUsers);
router.get("/expert-verification", require("../controllers/expertController").listVerificationRequests);
router.get("/expert-verification/:id/documents/:index", require("../controllers/expertController").getVerificationDocument);
router.patch("/expert-verification/:id", require("../controllers/expertController").reviewVerificationRequest);
const bookingController = require("../controllers/expertBookingController");
router.get("/expert-booking-refunds", bookingController.listRefundRequests);
router.patch("/expert-booking-refunds/:id", bookingController.reviewRefundRequest);

module.exports = router;
