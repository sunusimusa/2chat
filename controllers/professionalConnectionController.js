"use strict";
const mongoose = require("mongoose");
const User = require("../models/User");
const ProfessionalConnection = require("../models/ProfessionalConnection");
const fail = (res, status, message) => res.status(status).json({ success: false, message });
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function blocked(a, b) {
  return (a.blockedUsers || []).some(id => String(id) === String(b._id)) ||
    (b.blockedUsers || []).some(id => String(id) === String(a._id));
}
function publicMember(user) {
  return { id: String(user._id), username: user.username, firstName: user.firstName || "",
    lastName: user.lastName || "", avatar: user.avatar || "/images/default.png",
    cover: user.cover || "/images/default-cover.jpg", bio: user.bio || "" };
}
async function relationFor(me, other) {
  const relation = await ProfessionalConnection.findOne({
    $or: [{ requester: me, recipient: other }, { requester: other, recipient: me }],
    status: { $in: ["pending", "accepted"] }
  }).lean();
  if (!relation) return { status: "none", requestId: null };
  if (relation.status === "accepted") return { status: "connected", requestId: String(relation._id) };
  return { status: String(relation.requester) === String(me) ? "pending_sent" : "pending_received", requestId: String(relation._id) };
}
exports.getPublicProfile = async (req, res) => {
  try {
    const username = String(req.params.username || "").trim();
    if (!username) return fail(res, 400, "Username is required.");
    const user = await User.findOne({ username,
      isSuspended: { $ne: true }, deletionScheduledFor: null })
      .select("username firstName lastName avatar cover bio blockedUsers").lean();
    if (!user || blocked(req.user, user)) return fail(res, 404, "Member not found.");
    const [connections, relation] = await Promise.all([
      ProfessionalConnection.countDocuments({ status: "accepted", $or: [{ requester: user._id }, { recipient: user._id }] }),
      String(req.user._id) === String(user._id) ? Promise.resolve({ status: "self", requestId: null }) : relationFor(req.user._id, user._id)
    ]);
    return res.json({ success: true, member: publicMember(user), connections, relation });
  } catch (error) {
    console.error("NETWORK PROFILE ERROR:", error.message);
    return fail(res, 500, "Unable to load this member profile.");
  }
};
exports.sendRequest = async (req, res) => {
  try {
    const username = String(req.params.username || "").trim();
    const target = await User.findOne({ username: { $regex: "^" + escapeRegex(username) + "$", $options: "i" },
      isSuspended: { $ne: true }, deletionScheduledFor: null }).select("_id username blockedUsers");
    if (!target || String(target._id) === String(req.user._id) || blocked(req.user, target)) return fail(res, 404, "This member is unavailable.");
    const existing = await ProfessionalConnection.findOne({
      $or: [{ requester: req.user._id, recipient: target._id }, { requester: target._id, recipient: req.user._id }],
      status: { $in: ["pending", "accepted"] }
    });
    if (existing?.status === "accepted") return fail(res, 409, "You are already connected.");
    if (existing?.status === "pending") return fail(res, 409,
      String(existing.requester) === String(req.user._id) ? "Your invitation is already pending." : "This member has already invited you. Check your invitations.");
    const activePairKey = [String(req.user._id), String(target._id)].sort().join(":");
    const request = await ProfessionalConnection.create({ requester: req.user._id, recipient: target._id, activePairKey });
    return res.status(201).json({ success: true, status: "pending_sent", requestId: String(request._id) });
  } catch (error) {
    console.error("NETWORK CONNECT ERROR:", error.message);
    return fail(res, 500, "Unable to send connection invitation.");
  }
};
exports.respondRequest = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.requestId)) return fail(res, 400, "Invalid invitation.");
    if (!["accepted", "declined"].includes(req.body?.status)) return fail(res, 400, "Choose accept or decline.");
    const request = await ProfessionalConnection.findOneAndUpdate(
      { _id: req.params.requestId, recipient: req.user._id, status: "pending" },
      { $set: { status: req.body.status, respondedAt: new Date() }, ...(req.body.status === "declined" ? { $unset: { activePairKey: 1 } } : {}) }, { new: true }
    );
    if (!request) return fail(res, 404, "Pending invitation not found.");
    return res.json({ success: true, status: request.status });
  } catch (error) {
    console.error("NETWORK INVITATION RESPONSE ERROR:", error.message);
    return fail(res, 500, "Unable to respond to invitation.");
  }
};
exports.removeConnection = async (req, res) => {
  try {
    const username = String(req.params.username || "").trim();
    const target = await User.findOne({ username: { $regex: "^" + escapeRegex(username) + "$", $options: "i" } }).select("_id");
    if (!target) return fail(res, 404, "Member not found.");
    const result = await ProfessionalConnection.findOneAndUpdate(
      { $or: [{ requester: req.user._id, recipient: target._id }, { requester: target._id, recipient: req.user._id }], status: "accepted" },
      { $set: { status: "removed", respondedAt: new Date() }, $unset: { activePairKey: 1 } }, { new: true }
    );
    if (!result) return fail(res, 404, "Connection not found.");
    return res.json({ success: true, status: "none" });
  } catch (error) {
    console.error("NETWORK REMOVE CONNECTION ERROR:", error.message);
    return fail(res, 500, "Unable to remove connection.");
  }
};
exports.listMyNetwork = async (req, res) => {
  try {
    const records = await ProfessionalConnection.find({
      $or: [{ requester: req.user._id }, { recipient: req.user._id }], status: { $in: ["pending", "accepted"] }
    }).sort({ updatedAt: -1 }).limit(200)
      .populate("requester", "username firstName lastName avatar blockedUsers")
      .populate("recipient", "username firstName lastName avatar blockedUsers").lean();
    const invitations = [], connections = [];
    for (const record of records) {
      const incoming = String(record.recipient?._id) === String(req.user._id);
      const other = incoming ? record.requester : record.recipient;
      if (!other) continue;
      const viewerBlockedOther = (req.user.blockedUsers || []).some(id => String(id) === String(other._id));
      const otherBlockedViewer = (other.blockedUsers || []).some(id => String(id) === String(req.user._id));
      if (viewerBlockedOther || otherBlockedViewer) continue;

      // Never expose internal block lists in the public network response.
      const member = {
        _id: other._id, username: other.username,
        firstName: other.firstName || "", lastName: other.lastName || "",
        avatar: other.avatar || "/images/default.png"
      };
      const item = { id: String(record._id), member, createdAt: record.createdAt };
      if (record.status === "accepted") connections.push(item);
      else invitations.push({ ...item, direction: incoming ? "incoming" : "outgoing" });
    }
    return res.json({ success: true, invitations, connections });
  } catch (error) {
    console.error("NETWORK LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load your network.");
  }
};
