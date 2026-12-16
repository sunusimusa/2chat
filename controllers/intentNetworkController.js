"use strict";

const mongoose = require("mongoose");
const IntentCard = require("../models/IntentCard");
const ConnectionRequest = require("../models/ConnectionRequest");
const ProfessionalConnection = require("../models/ProfessionalConnection");
const User = require("../models/User");
const ExpertProfile = require("../models/ExpertProfile");
const { rankIntentCandidates } = require("../utils/intentNetworkMatcher");

const CATEGORIES = new Set(["technology", "business", "education", "career", "creator", "health", "personal_growth", "other"]);
const MODES = new Set(["learn_together", "mentor", "project_partner", "give_help", "service"]);
const LANGUAGES = new Set(["ha", "en", "ar", "fr", "es", "pt", "other"]);

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}
function validId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}
function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

exports.createIntentCard = async (req, res) => {
  try {
    const body = req.body || {};
    const headline = cleanText(body.headline, 100);
    const need = cleanText(body.need, 500);
    const offer = cleanText(body.offer, 500);
    if (headline.length < 3 || need.length < 5) return fail(res, 400, "Add a clear headline and explain what help you need.");
    if (!CATEGORIES.has(body.category)) return fail(res, 400, "Choose a valid category.");
    if (!MODES.has(body.collaborationMode)) return fail(res, 400, "Choose a valid collaboration mode.");
    if (body.visibility !== undefined && !["private", "public", "followers"].includes(body.visibility)) return fail(res, 400, "Choose a valid visibility setting.");
    const languages = Array.isArray(body.languages) ? [...new Set(body.languages.map(x => String(x).toLowerCase()))] : [];
    if (languages.length > 8 || languages.some(x => !LANGUAGES.has(x))) return fail(res, 400, "Choose up to 8 supported languages.");
    let expiresAt = null;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) return fail(res, 400, "Expiry date must be in the future.");
    }
    const card = await IntentCard.create({
      owner: req.user._id, headline, need, offer, category: body.category,
      collaborationMode: body.collaborationMode, languages,
      region: cleanText(body.region, 80),
      availability: ["flexible", "weekdays", "weekends", "evenings", "not_specified"].includes(body.availability) ? body.availability : "not_specified",
      visibility: body.visibility || "private", expiresAt
    });
    return res.status(201).json({ success: true, card });
  } catch (error) {
    console.error("INTENT CARD CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to create this Intent Card.");
  }
};

exports.listMyIntentCards = async (req, res) => {
  try {
    const cards = await IntentCard.find({ owner: req.user._id }).sort({ updatedAt: -1 }).lean();
    return res.json({ success: true, cards });
  } catch (error) {
    console.error("INTENT CARD LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load your Intent Cards.");
  }
};

exports.updateMyIntentCard = async (req, res) => {
  try {
    if (!validId(req.params.cardId)) return fail(res, 400, "Invalid Intent Card ID.");
    const card = await IntentCard.findOne({ _id: req.params.cardId, owner: req.user._id });
    if (!card) return fail(res, 404, "Intent Card not found.");
    const body = req.body || {};
    if (Object.hasOwn(body, "headline")) {
      const value = cleanText(body.headline, 100);
      if (value.length < 3) return fail(res, 400, "Headline must contain at least 3 characters.");
      card.headline = value;
    }
    if (Object.hasOwn(body, "need")) {
      const value = cleanText(body.need, 500);
      if (value.length < 5) return fail(res, 400, "Need must contain at least 5 characters.");
      card.need = value;
    }
    if (Object.hasOwn(body, "offer")) card.offer = cleanText(body.offer, 500);
    if (Object.hasOwn(body, "category")) {
      if (!CATEGORIES.has(body.category)) return fail(res, 400, "Choose a valid category.");
      card.category = body.category;
    }
    if (Object.hasOwn(body, "collaborationMode")) {
      if (!MODES.has(body.collaborationMode)) return fail(res, 400, "Choose a valid collaboration mode.");
      card.collaborationMode = body.collaborationMode;
    }
    if (Object.hasOwn(body, "visibility")) {
      if (!["private", "public", "followers"].includes(body.visibility)) return fail(res, 400, "Choose a valid visibility.");
      card.visibility = body.visibility;
    }
    if (Object.hasOwn(body, "status")) {
      if (!["active", "paused"].includes(body.status)) return fail(res, 400, "Choose a valid status.");
      card.status = body.status;
    }
    if (Object.hasOwn(body, "languages")) {
      if (!Array.isArray(body.languages) || body.languages.length > 8) return fail(res, 400, "Choose up to 8 languages.");
      const languages = [...new Set(body.languages.map(x => String(x).toLowerCase()))];
      if (languages.some(x => !LANGUAGES.has(x))) return fail(res, 400, "Unsupported language.");
      card.languages = languages;
    }
    if (Object.hasOwn(body, "region")) card.region = cleanText(body.region, 80);
    if (Object.hasOwn(body, "availability")) {
      if (!["flexible", "weekdays", "weekends", "evenings", "not_specified"].includes(body.availability)) return fail(res, 400, "Choose a valid availability.");
      card.availability = body.availability;
    }
    if (Object.hasOwn(body, "expiresAt")) {
      if (body.expiresAt === null || body.expiresAt === "") card.expiresAt = null;
      else {
        const date = new Date(body.expiresAt);
        if (Number.isNaN(date.getTime()) || date <= new Date()) return fail(res, 400, "Expiry date must be in the future.");
        card.expiresAt = date;
      }
    }
    await card.save();
    return res.json({ success: true, card });
  } catch (error) {
    console.error("INTENT CARD UPDATE ERROR:", error.message);
    return fail(res, 500, "Unable to update this Intent Card.");
  }
};

exports.deleteMyIntentCard = async (req, res) => {
  try {
    if (!validId(req.params.cardId)) return fail(res, 400, "Invalid Intent Card ID.");
    const card = await IntentCard.findOneAndDelete({ _id: req.params.cardId, owner: req.user._id });
    if (!card) return fail(res, 404, "Intent Card not found.");
    await ConnectionRequest.updateMany(
      { intentCard: card._id, status: "pending" },
      { $set: { status: "cancelled", respondedAt: new Date() } }
    );
    return res.json({ success: true, message: "Intent Card deleted." });
  } catch (error) {
    console.error("INTENT CARD DELETE ERROR:", error.message);
    return fail(res, 500, "Unable to delete this Intent Card.");
  }
};

exports.discoverIntentMatches = async (req, res) => {
  try {
    if (!validId(req.params.cardId)) return fail(res, 400, "Invalid Intent Card ID.");
    const ownCard = await IntentCard.findOne({ _id: req.params.cardId, owner: req.user._id, status: "active" }).lean();
    if (!ownCard) return fail(res, 404, "Active Intent Card not found.");
    const candidates = await IntentCard.find({
      _id: { $ne: ownCard._id }, owner: { $ne: req.user._id },
      status: "active", visibility: { $in: ["public", "followers"] },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    }).sort({ updatedAt: -1 }).limit(250).lean();
    const ownerIds = [...new Set(candidates.map(card => String(card.owner)))];
    const blockedByOthers = ownerIds.length ? await User.find({
      _id: { $in: ownerIds }, blockedUsers: req.user._id
    }).select("_id").lean() : [];
    const blockedIds = new Set([
      ...(req.user.blockedUsers || []).map(String),
      ...blockedByOthers.map(user => String(user._id))
    ]);
    const visibleOwnerIds = ownerIds.filter(id => !blockedIds.has(id));
    const owners = visibleOwnerIds.length ? await User.find({ _id: { $in: visibleOwnerIds }, isSuspended: { $ne: true }, deletionScheduledFor: null })
      .select("username avatar bio followers following").lean() : [];
    const ownerMap = new Map(owners.map(user => [String(user._id), user]));
    const eligible = candidates.filter(card => {
      const owner = ownerMap.get(String(card.owner));
      if (!owner) return false;
      if (card.visibility === "followers" && !(owner.followers || []).includes(req.user.username)) return false;
      return true;
    });
    const ranked = rankIntentCandidates(ownCard, eligible, {
      viewerId: String(req.user._id), blockedUserIds: [...blockedIds], allowedVisibility: ["public", "followers"]
    }).slice(0, 30);
    const matches = ranked.map(item => {
      const owner = ownerMap.get(String(item.candidate.owner));
      return {
        card: {
          id: String(item.candidate._id), headline: item.candidate.headline,
          need: item.candidate.need, offer: item.candidate.offer,
          category: item.candidate.category, collaborationMode: item.candidate.collaborationMode,
          languages: item.candidate.languages, region: item.candidate.region
        },
        member: { username: owner.username, avatar: owner.avatar || "", bio: owner.bio || "" },
        score: item.score, reasons: item.reasons
      };
    });
    return res.json({ success: true, matches, message: "Matches are relevance suggestions, not verified endorsements." });
  } catch (error) {
    console.error("INTENT MATCH DISCOVERY ERROR:", error.message);
    return fail(res, 500, "Unable to discover Intent matches.");
  }
};

exports.sendConnectionRequest = async (req, res) => {
  try {
    if (!validId(req.params.cardId)) return fail(res, 400, "Invalid Intent Card ID.");
    const card = await IntentCard.findOne({ _id: req.params.cardId, status: "active" });
    if (!card || String(card.owner) === String(req.user._id)) return fail(res, 404, "This Intent Card is unavailable.");
    if (card.expiresAt && card.expiresAt <= new Date()) return fail(res, 404, "This Intent Card has expired.");
    const recipient = await User.findOne({ _id: card.owner, isSuspended: { $ne: true }, deletionScheduledFor: null }).select("_id username followers blockedUsers");
    if (!recipient || (recipient.blockedUsers || []).some(id => String(id) === String(req.user._id)) ||
        (req.user.blockedUsers || []).some(id => String(id) === String(recipient._id))) {
      return fail(res, 404, "This Intent Card is unavailable.");
    }
    if (card.visibility === "private") return fail(res, 404, "This Intent Card is unavailable.");
    if (card.visibility === "followers" && !(recipient.followers || []).includes(req.user.username)) {
      return fail(res, 404, "This Intent Card is unavailable.");
    }
    const message = cleanText(req.body?.message, 300);
    const request = await ConnectionRequest.create({
      intentCard: card._id, requester: req.user._id, recipient: recipient._id, message
    });
    return res.status(201).json({ success: true, request });
  } catch (error) {
    if (error && error.code === 11000) return fail(res, 409, "You already have a pending request for this Intent Card.");
    console.error("CONNECTION REQUEST CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to send this connection request.");
  }
};

exports.listConnectionRequests = async (req, res) => {
  try {
    const requests = await ConnectionRequest.find({
      $or: [{ requester: req.user._id }, { recipient: req.user._id }]
    }).sort({ createdAt: -1 }).limit(100).populate("intentCard", "headline category")
      .populate("requester", "username avatar").populate("recipient", "username avatar").lean();
    const memberIds = [...new Set(requests.flatMap(request => [
      request.requester?._id || request.requester,
      request.recipient?._id || request.recipient
    ]).filter(Boolean).map(String))];
    const verifiedProfiles = await ExpertProfile.find({
      user: { $in: memberIds }, verificationStatus: "verified"
    }).select("user").lean();
    const verifiedUserIds = new Set(verifiedProfiles.map(profile => String(profile.user)));
    return res.json({ success: true, requests: requests.map(request => ({
      ...request,
      isIncoming: String(request.recipient?._id || request.recipient) === String(req.user._id),
      requesterIsVerified: verifiedUserIds.has(String(request.requester?._id || request.requester)),
      recipientIsVerified: verifiedUserIds.has(String(request.recipient?._id || request.recipient))
    })) });
  } catch (error) {
    console.error("CONNECTION REQUEST LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load connection requests.");
  }
};

exports.respondConnectionRequest = async (req, res) => {
  try {
    if (!validId(req.params.requestId)) return fail(res, 400, "Invalid request ID.");
    if (!["accepted", "declined"].includes(req.body?.status)) return fail(res, 400, "Choose accepted or declined.");

    // Re-check both accounts and their current block lists at acceptance time.
    // A block or account restriction may have changed after the request was sent.
    if (req.body.status === "accepted") {
      const pending = await ConnectionRequest.findOne({
        _id: req.params.requestId, recipient: req.user._id, status: "pending"
      }).lean();
      if (!pending) return fail(res, 404, "Pending connection request not found.");
      const members = await User.find({
        _id: { $in: [pending.requester, pending.recipient] },
        isSuspended: { $ne: true }, deletionScheduledFor: null
      }).select("_id blockedUsers").lean();
      if (members.length !== 2) return fail(res, 409, "This connection is no longer available.");
      const memberMap = new Map(members.map(member => [String(member._id), member]));
      const requester = memberMap.get(String(pending.requester));
      const recipient = memberMap.get(String(pending.recipient));
      const requesterBlockedRecipient = (requester.blockedUsers || []).some(id => String(id) === String(pending.recipient));
      const recipientBlockedRequester = (recipient.blockedUsers || []).some(id => String(id) === String(pending.requester));
      if (requesterBlockedRecipient || recipientBlockedRequester) {
        return fail(res, 409, "This connection cannot be accepted because one member has blocked the other.");
      }
    }

    const request = await ConnectionRequest.findOneAndUpdate(
      { _id: req.params.requestId, recipient: req.user._id, status: "pending" },
      { $set: { status: req.body.status, respondedAt: new Date() } },
      { new: true }
    );
    if (!request) return fail(res, 404, "Pending connection request not found.");
    if (request.status === "accepted") {
      const activePairKey = [String(request.requester), String(request.recipient)].sort().join(":");
      try {
        await ProfessionalConnection.create({
          requester: request.requester, recipient: request.recipient, activePairKey
        });
      } catch (connectionError) {
        if (connectionError?.code !== 11000) throw connectionError;
      }
    }
    return res.json({ success: true, request });
  } catch (error) {
    console.error("CONNECTION REQUEST RESPONSE ERROR:", error.message);
    return fail(res, 500, "Unable to update this connection request.");
  }
};

exports.cancelConnectionRequest = async (req, res) => {
  try {
    if (!validId(req.params.requestId)) return fail(res, 400, "Invalid request ID.");
    const request = await ConnectionRequest.findOneAndUpdate(
      { _id: req.params.requestId, requester: req.user._id, status: "pending" },
      { $set: { status: "cancelled", respondedAt: new Date() } },
      { new: true }
    );
    if (!request) return fail(res, 404, "Pending connection request not found.");
    return res.json({ success: true, request });
  } catch (error) {
    console.error("CONNECTION REQUEST CANCEL ERROR:", error.message);
    return fail(res, 500, "Unable to cancel this connection request.");
  }
};
