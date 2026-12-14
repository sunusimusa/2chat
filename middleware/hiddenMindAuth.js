"use strict";
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const HiddenMindSession = require("../models/HiddenMindSession");

module.exports = async function hiddenMindAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, message: "Hidden Mind session required." });
    }
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    if (decoded.purpose === "2chat-hidden-mind-guest") {
      const session = await HiddenMindSession.findOne({ _id: decoded.sessionId, guestId: decoded.guestId });
      if (!session || session.userId || session.expiresAt <= new Date()) {
        return res.status(401).json({ success: false, message: "Guest session expired." });
      }
      req.hiddenMindSession = session;
      req.hiddenMindGuest = true;
      return next();
    }
    if (!decoded.id || !mongoose.Types.ObjectId.isValid(decoded.id)) {
      return res.status(401).json({ success: false, message: "Invalid account session." });
    }
    const user = await User.findById(decoded.id).select("-password +tokenVersion");
    if (!user || user.deletionScheduledFor ||
        (decoded.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({ success: false, message: "Account session expired." });
    }
    // Match the app's standard auth middleware: automatically clear an
    // expired temporary suspension instead of rejecting the account forever.
    if (user.isSuspended) {
      if (user.suspendedUntil && user.suspendedUntil <= new Date()) {
        user.isSuspended = false;
        user.suspensionReason = "";
        user.suspendedUntil = null;
        user.suspendedBy = null;
        await user.save();
      } else {
        return res.status(403).json({ success: false, suspended: true, message: "Your account has been suspended." });
      }
    }
    req.user = user;
    req.hiddenMindSession = await HiddenMindSession.findOne({ userId: user._id });
    req.hiddenMindGuest = false;
    return next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired Hidden Mind session." });
  }
};
