const router = require("express").Router();
const resolveB2MediaResponse = require("../middleware/resolveB2MediaResponse");
router.use(resolveB2MediaResponse);
const { rateLimit } = require("express-rate-limit");
const protect = require("../middleware/auth");
const adminAuth = require("../middleware/adminAuth");
const controller = require("../controllers/pageController");
const discoveryController = require("../controllers/pageDiscoveryController");
const optionalAuth = require("../middleware/optionalAuth");
const { profileUpload, validateProfileImage } = require("../middleware/profileUpload");

const createLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many Page creation attempts. Try again later." }
});
const verificationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many Page verification applications. Try again later." }
});
const reportLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many Page reports. Try again later." }
});

router.post("/", protect, createLimiter, controller.createPage);
router.post("/:pageId/media/:field", protect, profileUpload.single("image"), validateProfileImage, controller.uploadPageImage);
router.get("/mine", protect, controller.listMyPages);
router.get("/discover", optionalAuth, discoveryController.discoverPages);
router.get("/username/:username", controller.getPage);
router.patch("/:pageId", protect, controller.updatePage);
router.delete("/:pageId", protect, controller.deletePage);
router.get("/:pageId/followers", protect, controller.listPageFollowers);
router.get("/:pageId/blocks", protect, controller.listPageBlocks);

router.post("/:pageId/follow", protect, controller.followPage);
router.delete("/:pageId/follow", protect, controller.unfollowPage);

router.post("/:pageId/block/:userId", protect, controller.blockUserOnPage);
router.delete("/:pageId/block/:userId", protect, controller.unblockUserOnPage);
router.post("/:pageId/report", protect, reportLimiter, controller.reportPage);
router.post("/:pageId/verification/apply", protect, verificationLimiter, controller.applyForPageVerification);
router.post("/:pageId/verification/payments/initialize", protect, verificationLimiter, controller.initializePageVerificationPayment);
router.post("/verification/payments/verify", protect, controller.verifyPageVerificationPayment);

router.get("/admin/pages", protect, adminAuth, controller.listAdminPages);
router.put("/admin/pages/:pageId/status", protect, adminAuth, controller.adminUpdatePageStatus);
router.get("/admin/verification", protect, adminAuth, controller.listPageVerificationApplications);
router.put("/admin/verification/:pageId", protect, adminAuth, controller.reviewPageVerification);
router.get("/admin/reports", protect, adminAuth, controller.listPageReports);
router.put("/admin/reports/:reportId", protect, adminAuth, controller.moderatePageReport);

module.exports = router;
