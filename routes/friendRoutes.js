const router = require("express").Router();
const protect = require("../middleware/auth");

const {
    sendRequest,
    acceptRequest,
    rejectRequest,
    getRequests,
    getFriends
} = require("../controllers/friendController");

// Every friend operation is tied to the authenticated account.
router.post("/send", protect, sendRequest);
router.post("/accept", protect, acceptRequest);
router.post("/reject", protect, rejectRequest);
router.get("/requests/:username", protect, getRequests);
router.get("/list/:username", protect, getFriends);

module.exports = router;
