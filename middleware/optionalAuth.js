const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async function optionalAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";
        if (!header.startsWith("Bearer ")) return next();
        const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select("-password +tokenVersion");
        if (!user || user.isSuspended || user.deletionScheduledFor) return next();
        if ((decoded.tokenVersion || 0) !== (user.tokenVersion || 0)) return next();
        req.user = user;
        return next();
    } catch (_) {
        return next();
    }
};
