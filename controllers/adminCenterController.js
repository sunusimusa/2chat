const mongoose = require("mongoose");
const User = require("../models/User");
const AdminAuditLog = require("../models/AdminAuditLog");

function parsePage(value) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

function parseLimit(value) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100) : 25;
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.getAdminSession = async (req, res) => {
    return res.json({ success: true, admin: { id: String(req.admin._id), role: "admin" } });
};

exports.listAuditLogs = async (req, res) => {
    try {
        const page = parsePage(req.query.page);
        const limit = parseLimit(req.query.limit);
        const filter = {};
        if (req.query.action) filter.action = String(req.query.action).slice(0, 100);
        if (req.query.targetType) filter.targetType = String(req.query.targetType).slice(0, 50);
        if (req.query.actorId && mongoose.isValidObjectId(req.query.actorId)) filter.actorId = req.query.actorId;
        const [logs, total] = await Promise.all([
            AdminAuditLog.find(filter)
                .populate("actorId", "username firstName lastName")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            AdminAuditLog.countDocuments(filter)
        ]);
        return res.json({ success: true, logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error("ADMIN AUDIT LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load audit logs." });
    }
};

exports.listUsers = async (req, res) => {
    try {
        const page = parsePage(req.query.page);
        const limit = Math.min(parseLimit(req.query.limit), 50);
        const query = String(req.query.q || "").trim().slice(0, 60);
        const filter = {};
        if (query) {
            const safe = escapeRegex(query);
            filter.$or = [
                { username: { $regex: safe, $options: "i" } },
                { firstName: { $regex: safe, $options: "i" } },
                { lastName: { $regex: safe, $options: "i" } }
            ];
        }
        const [users, total] = await Promise.all([
            User.find(filter)
                .select("_id username firstName lastName avatar role isSuspended suspendedUntil createdAt verifiedBadgeStatus")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(filter)
        ]);
        return res.json({ success: true, users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error("ADMIN USER LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load users." });
    }
};
