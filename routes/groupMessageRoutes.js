const router = require("express").Router();
const resolveB2MediaResponse = require("../middleware/resolveB2MediaResponse");
router.use(resolveB2MediaResponse);

const protect = require("../middleware/auth");

router.use(protect);

const multer = require("multer");

const storage = multer.memoryStorage();

const { validateGroupMessageUploads } = require("../utils/groupMessageUploadValidation");

const validateUploadedMessageFiles = async (req, res, next) => {
    try {
        const result = await validateGroupMessageUploads(req.files);
        if (!result.valid) {
            return res.status(400).json({ success: false, message: result.message });
        }
        return next();
    } catch (error) {
        console.error("GROUP MESSAGE FILE VALIDATION ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to validate uploaded message files." });
    }
};

const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        if (
            file.fieldname === "image" &&
            file.mimetype.startsWith("image/")
        ) {
            return cb(null, true);
        }

        if (
            file.fieldname === "voice" &&
            file.mimetype.startsWith("audio/")
        ) {
            return cb(null, true);
        }

        cb(new Error("Invalid file type."));
    }
});

const {
    sendMessage,
    getMessages,
    reactToMessage,
    deleteMessage,
    editMessage,
    markMessageAsSeen,
    pinMessage,
    unpinMessage
} = require("../controllers/groupMessageController");

/* ==========================
GROUP MESSAGES
========================== */

// Send Text + Image + Voice
router.post(
    "/send",
    upload.fields([
        {
            name: "image",
            maxCount: 1
        },
        {
            name: "voice",
            maxCount: 1
        }
    ]),
    validateUploadedMessageFiles,
    sendMessage
);

// React to message
router.put(
    "/react",
    reactToMessage
);

router.put(
    "/edit",
    editMessage
);

// Mark message as seen
router.put(
    "/seen",
    markMessageAsSeen
);

    // Pin group message
router.put(
    "/pin",
    pinMessage
);

// Unpin group message
router.put(
    "/unpin",
    unpinMessage
);    

// Load Group Messages
router.get(
    "/:groupId",
    getMessages
);

router.put(
    "/delete",
    deleteMessage
);

module.exports = router;
