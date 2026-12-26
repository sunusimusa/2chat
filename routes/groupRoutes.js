const router = require("express").Router();
const resolveB2MediaResponse = require("../middleware/resolveB2MediaResponse");
router.use(resolveB2MediaResponse);

const protect = require("../middleware/auth");
const optionalAuth = require("../middleware/optionalAuth");

const multer = require("multer");


const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 2
    },

    fileFilter: (req, file, cb) => {

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(
                new Error("Only JPG, PNG and WEBP images are allowed.")
            );
        }

        cb(null, true);
    }
});


const validateGroupImages = async (req, res, next) => {
    try {
        const { fileTypeFromBuffer } = await import("file-type");

        const files = [
            ...(req.files?.avatar || []),
            ...(req.files?.cover || [])
        ];

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        for (const file of files) {
            const detectedType = await fileTypeFromBuffer(file.buffer);

            if (
                !detectedType ||
                !allowedTypes.includes(detectedType.mime) ||
                detectedType.mime !== file.mimetype
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid image file. Only genuine JPG, PNG and WEBP images are allowed."
                });
            }
        }

        next();

    } catch (error) {
        console.error("GROUP IMAGE VALIDATION ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to validate uploaded images."
        });
    }
};
    
const {
    createGroup,
    getGroups,
    getMyGroups,
    getGroup,
    getGroupByInviteCode,
    joinGroup,
    leaveGroup,
    deleteGroup,
    addMember,
    promoteToAdmin,
    removeAdmin,
    updateGroupSettings,

    // GROUP INVITATIONS
    sendGroupInvitation,
getMyGroupInvitations,
getSentGroupInvitations,
acceptGroupInvitation,
rejectGroupInvitation
    
} = require("../controllers/groupController");


// ==================================================
// GROUPS
// ==================================================

router.post(
    "/create",
    protect,
    createGroup
);

router.get(
    "/all",
    optionalAuth,
    getGroups
);

// Native client: return only groups for the authenticated user.
// Keep this before /:id so "mine" is not treated as a group ID.
router.get(
    "/mine",
    protect,
    getMyGroups
);


// ==================================================
// GROUP INVITATIONS
// IMPORTANT: THESE MUST COME BEFORE /:id
// ==================================================

// Send invitation
router.post(
    "/invite",
    protect,
    sendGroupInvitation
);


// GET INVITATIONS ALREADY SENT BY THIS USER
router.get(
    "/invitations/sent/:username",
    protect,
    getSentGroupInvitations
);

router.get(
    "/invitations/:username",
    protect,
    getMyGroupInvitations
);
    

// Accept invitation
router.put(
    "/invite/accept",
    protect,
    acceptGroupInvitation
);

// Reject invitation
router.put(
    "/invite/reject",
    protect,
    rejectGroupInvitation
);

// ==================================================
// GROUP ACTIONS
// ==================================================

router.put(
    "/join",
    protect,
    joinGroup
);

router.put(
    "/leave",
    protect,
    leaveGroup
);

router.delete(
    "/delete",
    protect,
    deleteGroup
);

router.put(
    "/add-member", 
    protect,
    addMember
);

router.put(
    "/make-admin",
    protect,
    promoteToAdmin
);

router.put(
    "/remove-admin",
    protect,
    removeAdmin
);


// ==================================================
// GROUP SETTINGS
// ==================================================

router.put(
    "/settings",
    protect,
    upload.fields([
        { name: "avatar", maxCount: 1 },
        { name: "cover", maxCount: 1 }
    ]),
    validateGroupImages,
    updateGroupSettings
);

// ==================================================
// GET GROUP BY INVITE CODE
// IMPORTANT: MUST COME BEFORE /:id
// ==================================================

router.get(
    "/invite/:inviteCode",
    optionalAuth,
    getGroupByInviteCode
);

// ==================================================
// GET SINGLE GROUP
// IMPORTANT: KEEP THIS AT THE VERY END
// ==================================================

router.get(
    "/:id",
    optionalAuth,
    getGroup
);


module.exports = router;
