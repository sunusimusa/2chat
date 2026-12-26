const router = require("express").Router();
const resolveB2MediaResponse = require("../middleware/resolveB2MediaResponse");
router.use(resolveB2MediaResponse);
const { rateLimit } = require("express-rate-limit");
const protect = require("../middleware/auth");
const optionalAuth = require("../middleware/optionalAuth");
const upload = require("../middleware/upload");
const controller = require("../controllers/pageSocialController");

const postLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });
const commentLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false });

router.get("/:pageId/access", protect, controller.getPageAccess);
router.get("/:pageId/insights", protect, controller.getPageInsights);
router.get("/:pageId/notification-preference", protect, controller.getPageNotificationPreference);
router.put("/:pageId/notification-preference", protect, controller.updatePageNotificationPreference);
router.get("/feed", optionalAuth, controller.listPublicPageFeed);
router.get("/:pageId/posts", optionalAuth, controller.listPagePosts);
router.post("/:pageId/posts", protect, postLimiter, upload.single("file"), controller.createPagePost);
router.delete("/posts/:postId", protect, controller.deletePagePost);
router.put("/posts/:postId/pin", protect, controller.togglePagePostPin);
router.post("/posts/:postId/like", protect, commentLimiter, controller.togglePagePostLike);
router.get("/posts/:postId/comments", controller.listPagePostComments);
router.post("/posts/:postId/comments", protect, commentLimiter, controller.addPagePostComment);
router.post("/posts/:postId/share", controller.sharePagePost);

module.exports = router;
