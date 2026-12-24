const router = require("express").Router();
const protect = require("../middleware/auth");

const {
    createStatus,
    getStatuses,
    getStatusById,
    viewStatus
} = require("../controllers/statusController");

// Upload Status
router.post("/create", protect, createStatus);

// Get all Status
router.get("/all", getStatuses);

// Get one Status
router.get("/view/:id", getStatusById);

// Mark Status as viewed
router.put("/view/:id", protect, viewStatus);

module.exports = router;
