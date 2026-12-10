const router = require("express").Router();
const protect = require("../middleware/auth");
const adminAuth = require("../middleware/adminAuth");
const controller = require("../controllers/adminCenterController");

router.use(protect, adminAuth);
router.get("/session", controller.getAdminSession);
router.get("/audit-logs", controller.listAuditLogs);
router.get("/users", controller.listUsers);

module.exports = router;
