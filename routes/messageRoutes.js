const router = require("express").Router();
const resolveB2MediaResponse = require("../middleware/resolveB2MediaResponse");
router.use(resolveB2MediaResponse);

const upload = require("../middleware/upload");

const protect = require("../middleware/auth");
const { validateImageUpload, validateVoiceUpload } = require("../middleware/validateMediaUpload");

const {
    sendMessage,
    sendVoice,
    getMessages,
    getChats,
    reactMessage,
    deleteMessage,
    clearChat,
    deleteForEveryone
} = require("../controllers/messageController");


// ================= SEND =================

router.post(
    "/send",
    protect,
    upload.array("file", 5),
    validateImageUpload,
    sendMessage
);

router.post(
    "/voice",
    protect,
    upload.single("voice"),
    validateVoiceUpload,
    sendVoice
);

// ================= GET =================

router.get(
    "/chat",
    protect,
    getMessages
);

router.get(
    "/list/:username",
    protect,
    getChats
);


// ================= REACTIONS =================

router.put(
    "/react",
    protect,
    reactMessage
);


// ================= DELETE =================

router.delete(
    "/delete/:id",
    protect,
    deleteMessage
);

router.put(
    "/delete-everyone/:id",
    protect,
    deleteForEveryone
);

router.delete(
    "/clear/:user1/:user2",
    protect,
    clearChat
);

module.exports = router;
