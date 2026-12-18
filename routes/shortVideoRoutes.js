const router = require("express").Router();

const multer = require("multer");
const upload = require("../middleware/shortVideoUpload");

// Keep Multer/transport failures inside the Shorts API so the client always
// receives a JSON response instead of an Express HTML error page.
function handleShortUploadError(err, req, res, next) {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
        const messages = {
            LIMIT_FILE_SIZE: "Video is larger than the 100MB upload limit.",
            LIMIT_FILE_COUNT: "Please upload one video at a time.",
            LIMIT_UNEXPECTED_FILE: "Unexpected upload field. Please select the video again."
        };

        const message = messages[err.code] || "Unable to receive the video upload.";
        console.error("SHORT UPLOAD MULTER ERROR:", err.code, err.message);

        return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
            success: false,
            code: err.code,
            message
        });
    }

    console.error("SHORT UPLOAD REQUEST ERROR:", err.message || err);
    return res.status(400).json({
        success: false,
        message: err.message === "Unsupported file type"
            ? "Please select a supported video file."
            : "Unable to receive the video. Please try again."
    });
}

const protect = require("../middleware/auth");

const adminAuth = require("../middleware/adminAuth");

const {
    moderateShort,
    getPendingShorts
} = require("../controllers/shortModerationController");

const {
    uploadVideo,
    getVideos,
    likeVideo,
    commentVideo,
    replyToComment,
    addView,
    saveVideo,
    migrateLegacyShorts,
    getSavedVideos,
    getForYouVideos,
    addWatchTime,
    getTrendingVideos,
    addShare,
    getAnalytics,
    getAnalyticsChart,
    getTopVideos,
    getFollowersGrowth,
    getCreatorLevel,
    getCreatorBadge,
    searchShorts,
    getShortById,
    getUserShorts,
    editMyShort,
    deleteMyShort
} = require("../controllers/shortVideoController");

// Upload Short Video
router.post(
    "/upload",
    protect,
    upload.single("video"),
    uploadVideo,
    handleShortUploadError
);

router.post(
    "/admin/migrate-legacy",
    protect,
    adminAuth,
    migrateLegacyShorts
);

// Admin: Moderate Short Video
router.put(
    "/admin/moderate/:id",
    protect,
    adminAuth,
    moderateShort
);

// Admin: Get Pending Shorts
router.get(
    "/admin/pending",
    protect,
    adminAuth,
    getPendingShorts
);

// Get All Videos
router.get("/all", getVideos);

// Like
router.put("/like", protect, likeVideo);

router.put("/comment", protect, commentVideo);
router.put("/comment/reply", protect, replyToComment);

// View
router.put("/view/:id", protect, addView);

router.put("/share/:id", protect, addShare);

// Save / Unsave Video
router.put("/save", protect, saveVideo);

router.get("/saved", protect, getSavedVideos);

router.get("/foryou", protect, getForYouVideos);

router.put("/watch/:id", protect, addWatchTime);

router.get("/trending", getTrendingVideos);

router.get("/analytics", protect, getAnalytics);

router.get("/analytics-chart", protect, getAnalyticsChart);

router.get(
    "/analytics/top",
    protect,
    getTopVideos
);

router.get(
    "/analytics/followers",
    protect,
    getFollowersGrowth
);

router.get(
    "/analytics/level",
    protect,
    getCreatorLevel
);

router.get(
    "/creator-badge",
    protect,
    getCreatorBadge
);

router.get(
"/search/:keyword",
searchShorts
);

// Get Single Short by ID
router.get("/video/:id",getShortById);

// Get public Shorts by profile username
router.get(
    "/user/:username",
    getUserShorts
);

// Edit My Short
router.put("/:id", protect, editMyShort);

// Delete My Short
router.delete("/:id", protect, deleteMyShort);

module.exports = router;
