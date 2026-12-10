const AdminAuditLog = require("../models/AdminAuditLog");

async function writeAdminAuditLog(req, entry) {
    try {
        if (!req || !req.admin || !req.admin._id) return;
        const safeMetadata = entry.metadata && typeof entry.metadata === "object"
            ? entry.metadata
            : {};
        await AdminAuditLog.create({
            actorId: req.admin._id,
            action: String(entry.action || "admin_action").slice(0, 100),
            targetType: String(entry.targetType || "unknown").slice(0, 50),
            targetId: String(entry.targetId || "").slice(0, 100),
            summary: String(entry.summary || "Administrative action").slice(0, 500),
            reason: String(entry.reason || "").slice(0, 1000),
            metadata: safeMetadata,
            ipAddress: String(req.ip || "").slice(0, 100),
            userAgent: String(req.get ? req.get("user-agent") || "" : "").slice(0, 300)
        });
    } catch (error) {
        // Audit persistence must not turn a successful moderation action into a failed response.
        console.error("ADMIN AUDIT LOG WRITE ERROR:", error.message);
    }
}

module.exports = { writeAdminAuditLog };
