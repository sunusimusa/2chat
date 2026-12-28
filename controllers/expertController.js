"use strict";

const mongoose = require("mongoose");
const ExpertProfile = require("../models/ExpertProfile");
const User = require("../models/User");
const { uploadBufferToB2, makeB2ObjectKey, createB2SignedDownloadUrl, deleteVideoFromB2 } = require("../config/backblaze");

const CATEGORIES = new Set(["technology", "business", "education", "career", "creator", "health", "personal_growth", "other"]);
const LANGUAGES = new Set(["ha", "en", "ar", "fr", "es", "pt", "other"]);
const LEVELS = new Set(["beginner", "intermediate", "advanced"]);
const EXPERIENCE = new Set(["beginner", "intermediate", "advanced", "professional"]);
const MODES = new Set(["free", "paid", "both"]);
const AVAILABILITY = new Set(["flexible", "weekdays", "weekends", "evenings", "not_specified"]);

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}
function text(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function list(value, max, allowed) {
  if (!Array.isArray(value) || value.length > max) return null;
  const values = [...new Set(value.map(item => String(item).trim().toLowerCase()).filter(Boolean))];
  if (values.some(item => item.length > 60 || (allowed && !allowed.has(item)))) return null;
  return values;
}
function profilePayload(body) {
  const title = text(body.title, 100);
  const description = text(body.description, 1200);
  const skills = list(body.skills, 20);
  const languages = body.languages === undefined ? [] : list(body.languages, 8, LANGUAGES);
  const teachingLevels = body.teachingLevels === undefined ? ["beginner"] : list(body.teachingLevels, 3, LEVELS);
  if (title.length < 3 || description.length < 20 || !CATEGORIES.has(body.category) ||
      !skills || skills.length < 1 || skills.some(skill => skill.length < 2) ||
      !languages || !teachingLevels || teachingLevels.length < 1 ||
      !EXPERIENCE.has(body.experienceLevel) || !MODES.has(body.serviceMode)) return null;

  const years = body.experienceYears === undefined ? 0 : Number(body.experienceYears);
  if (!Number.isFinite(years) || years < 0 || years > 60) return null;
  const availability = body.availability === undefined ? "not_specified" : body.availability;
  if (!AVAILABILITY.has(availability)) return null;

  const currency = body.priceCurrency === undefined ? "NGN" : body.priceCurrency;
  if (currency !== "NGN") return null;
  let priceAmount = null;
  if (body.priceAmount !== undefined && body.priceAmount !== null && body.priceAmount !== "") {
    priceAmount = Number(body.priceAmount);
    if (!Number.isFinite(priceAmount) || priceAmount <= 0 || priceAmount > 100000000) return null;
  }
  if (body.serviceMode === "paid" && priceAmount === null) return null;
  return { title, description, category: body.category, skills, languages, teachingLevels,
    experienceLevel: body.experienceLevel, experienceYears: years, serviceMode: body.serviceMode,
    priceAmount, priceCurrency: currency, availability };
}

function publicProfile(profile, user) {
  return {
    id: String(profile._id), title: profile.title, category: profile.category,
    skills: profile.skills, description: profile.description,
    experienceLevel: profile.experienceLevel, experienceYears: profile.experienceYears,
    languages: profile.languages, teachingLevels: profile.teachingLevels,
    serviceMode: profile.serviceMode, priceAmount: profile.priceAmount,
    priceCurrency: profile.priceCurrency, availability: profile.availability,
    verificationStatus: profile.verificationStatus, updatedAt: profile.updatedAt,
    member: { username: user.username, avatar: user.avatar || "", bio: user.bio || "" }
  };
}


exports.submitVerificationRequest = async (req, res) => {
  try {
    const fullName = text(req.body.fullName, 120);
    const credentials = text(req.body.credentials, 1500);
    const evidenceUrl = text(req.body.evidenceUrl, 500);
    const documents = Array.isArray(req.body.documents) ? req.body.documents : [];
    if (fullName.length < 3 || credentials.length < 30) return fail(res, 400, "Enter your full legal name and at least 30 characters describing your qualifications.");
    if (!documents.length || documents.length > 5) return fail(res, 400, "Upload at least one and no more than five certificate or qualification documents. A link alone is not accepted.");
    if (evidenceUrl) {
      let parsed;
      try { parsed = new URL(evidenceUrl); } catch (_) { return fail(res, 400, "Evidence link must be a valid URL."); }
      if (!["http:", "https:"].includes(parsed.protocol)) return fail(res, 400, "Only HTTP or HTTPS evidence links are accepted.");
    }
    const profile = await ExpertProfile.findOne({ user: req.user._id });
    if (!profile) return fail(res, 404, "Create and save your Expert Profile before requesting verification.");
    if (profile.verificationStatus === "verified") return fail(res, 409, "Your Expert Profile is already verified.");
    if (profile.verificationStatus === "pending") return fail(res, 409, "Your verification request is already under review.");
    const uploaded = [];
    const uploadedKeys = [];
    for (const item of documents) {
      if (!item || typeof item.data !== "string" || item.data.length > 7 * 1024 * 1024) return fail(res, 400, "Each document must be a supported file no larger than 5 MB.");
      const match = item.data.match(/^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return fail(res, 400, "Only PDF, JPG, PNG and WEBP certificate documents are accepted.");
      const buffer = Buffer.from(match[2], "base64");
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) return fail(res, 400, "Each document must be no larger than 5 MB.");
      const mime = match[1];
      const validSignature = mime === "application/pdf" ? buffer.subarray(0, 5).toString() === "%PDF-" :
        mime === "image/png" ? buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
        mime === "image/jpeg" ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff :
        mime === "image/webp" ? buffer.subarray(0,4).toString() === "RIFF" && buffer.subarray(8,12).toString() === "WEBP" : false;
      if (!validSignature) return fail(res, 400, "A document's file contents do not match its declared file type.");
      const format = mime === "application/pdf" ? "pdf" : mime.split("/")[1];
      const key = makeB2ObjectKey("2chat/expert-verification/" + String(req.user._id), "document." + format);
      const storageRef = await uploadBufferToB2(buffer, mime, key);
      uploadedKeys.push(key);
      uploaded.push({ name: text(item.name || ("qualification." + format), 160), secureUrl: storageRef,
        storageKey: key, publicId: "", format, bytes: buffer.length, uploadedAt: new Date() });
    }
    profile.verificationRequest = { fullName, credentials, evidenceUrl, evidenceDocuments: uploaded,
      submittedAt: new Date(), reviewedAt: null, reviewedBy: null, reviewNote: "" };
    profile.verificationStatus = "pending";
    try {
      await profile.save();
    } catch (saveError) {
      await Promise.allSettled(uploadedKeys.map(key => deleteVideoFromB2(key)));
      throw saveError;
    }
    return res.status(201).json({ success: true, message: "Verification request submitted with uploaded documents for admin review.", verificationStatus: "pending", documentCount: uploaded.length });
  } catch (error) {
    console.error("EXPERT VERIFICATION SUBMIT ERROR:", error.message);
    return fail(res, 500, "Could not submit your verification request.");
  }
};

exports.getVerificationDocument = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Invalid expert profile ID.");
    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0 || index > 4) return fail(res, 400, "Invalid evidence document index.");
    const profile = await ExpertProfile.findOne({ _id: req.params.id, verificationStatus: { $in: ["pending", "verified", "rejected"] } })
      .select("verificationRequest.evidenceDocuments");
    const doc = profile?.verificationRequest?.evidenceDocuments?.[index];
    if (!doc || !["pdf", "jpg", "jpeg", "png", "webp"].includes(doc.format)) return fail(res, 404, "Evidence document not found.");
    let url;
    if (typeof doc.storageKey === "string" && doc.storageKey.startsWith("2chat/expert-verification/")) {
      url = createB2SignedDownloadUrl(doc.storageKey, 300);
    } else if (doc.publicId) {
      const cloudinary = require("../config/cloudinary");
      url = cloudinary.utils.private_download_url(doc.publicId, doc.format, {
        resource_type: doc.format === "pdf" ? "raw" : "image",
        type: "authenticated",
        expires_at: Math.floor(Date.now() / 1000) + 300
      });
    } else {
      return fail(res, 404, "Evidence document not found.");
    }
    return res.json({ success: true, url });
  } catch (error) {
    console.error("EXPERT VERIFICATION DOCUMENT ACCESS ERROR:", error.message);
    return fail(res, 500, "Could not create a secure document review link.");
  }
};

exports.listVerificationRequests = async (req, res) => {
  try {
    const requests = await ExpertProfile.find({ verificationStatus: "pending" })
      .select("user title category skills verificationStatus verificationRequest createdAt")
      .populate("user", "username avatar")
      .sort({ "verificationRequest.submittedAt": 1 }).limit(100).lean();
    return res.json({ success: true, requests });
  } catch (error) {
    console.error("EXPERT VERIFICATION LIST ERROR:", error.message);
    return fail(res, 500, "Could not load expert verification requests.");
  }
};

exports.reviewVerificationRequest = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, "Invalid expert profile ID.");
    const status = req.body.status;
    if (!["verified", "rejected"].includes(status)) return fail(res, 400, "Choose verified or rejected.");
    const reviewNote = text(req.body.reviewNote, 500);
    const reviewedAt = new Date();
    const reviewFilter = { _id: req.params.id, verificationStatus: "pending" };
    if (status === "verified") reviewFilter["verificationRequest.evidenceDocuments.0"] = { $exists: true };
    const profile = await ExpertProfile.findOneAndUpdate(
      reviewFilter,
      { $set: {
        verificationStatus: status,
        "verificationRequest.reviewedAt": reviewedAt,
        "verificationRequest.reviewedBy": req.admin._id,
        "verificationRequest.reviewNote": reviewNote
      } },
      { new: true, runValidators: true }
    );
    if (!profile) return fail(res, 409, "This request has already been reviewed or is no longer pending.");
    const { writeAdminAuditLog } = require("../utils/adminAudit");
    await writeAdminAuditLog(req, {
      action: "expert_verification_" + status,
      targetType: "expert_profile",
      targetId: profile._id,
      summary: "Admin " + status + " an expert verification request",
      reason: reviewNote,
      metadata: { memberId: String(profile.user) }
    });
    return res.json({ success: true, message: "Expert verification " + status + ".", verificationStatus: status });
  } catch (error) {
    console.error("EXPERT VERIFICATION REVIEW ERROR:", error.message);
    return fail(res, 500, "Could not review this verification request.");
  }
};

exports.getMyProfile = async (req, res) => {
  try {
    const profile = await ExpertProfile.findOne({ user: req.user._id }).lean();
    return res.json({ success: true, profile });
  } catch (error) {
    console.error("EXPERT PROFILE READ ERROR:", error.message);
    return fail(res, 500, "Unable to load your expert profile.");
  }
};

exports.createOrUpdateProfile = async (req, res) => {
  try {
    const payload = profilePayload(req.body || {});
    if (!payload) return fail(res, 400, "Check your title, description, category, skills, experience, service mode, price and other selections.");
    const profile = await ExpertProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: payload, $setOnInsert: { user: req.user._id, verificationStatus: "unverified" } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({ success: true, profile, message: "Expert profile saved. Verification has not been granted." });
  } catch (error) {
    console.error("EXPERT PROFILE SAVE ERROR:", error.message);
    return fail(res, 500, "Unable to save your expert profile.");
  }
};

exports.updateStatus = async (req, res) => {
  try {
    if (!["active", "paused"].includes(req.body?.status)) return fail(res, 400, "Choose active or paused.");
    const profile = await ExpertProfile.findOneAndUpdate(
      { user: req.user._id }, { $set: { status: req.body.status } }, { new: true, runValidators: true }
    );
    if (!profile) return fail(res, 404, "Expert profile not found.");
    return res.json({ success: true, profile });
  } catch (error) {
    console.error("EXPERT PROFILE STATUS ERROR:", error.message);
    return fail(res, 500, "Unable to update your expert profile.");
  }
};

exports.discoverExperts = async (req, res) => {
  try {
    const filter = { status: "active" };
    if (req.query.category) {
      if (!CATEGORIES.has(req.query.category)) return fail(res, 400, "Choose a valid category.");
      filter.category = req.query.category;
    }
    if (req.query.serviceMode) {
      if (!MODES.has(req.query.serviceMode)) return fail(res, 400, "Choose a valid service mode.");
      filter.serviceMode = { $in: req.query.serviceMode === "both" ? ["both"] : [req.query.serviceMode, "both"] };
    }
    if (req.query.language) {
      if (!LANGUAGES.has(req.query.language)) return fail(res, 400, "Choose a supported language.");
      filter.languages = req.query.language;
    }
    if (req.query.teachingLevel) {
      if (!LEVELS.has(req.query.teachingLevel)) return fail(res, 400, "Choose a valid teaching level.");
      filter.teachingLevels = req.query.teachingLevel;
    }
    if (req.query.experienceLevel) {
      if (!EXPERIENCE.has(req.query.experienceLevel)) return fail(res, 400, "Choose a valid experience level.");
      filter.experienceLevel = req.query.experienceLevel;
    }

    const skill = text(req.query.skill, 60);
    if (req.query.skill && skill.length < 2) return fail(res, 400, "Enter at least 2 characters for a skill search.");
    if (skill) {
      filter.skills = { $regex: skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    }

    const profiles = await ExpertProfile.find(filter).sort({ updatedAt: -1 }).limit(100).lean();
    const userIds = profiles.map(profile => profile.user);
    const users = userIds.length ? await User.find({
      _id: { $in: userIds }, isSuspended: { $ne: true }, deletionScheduledFor: null,
      blockedUsers: { $nin: [req.user._id] }
    }).select("username avatar bio blockedUsers").lean() : [];
    const userMap = new Map(users.filter(user => !(user.blockedUsers || []).some(id => String(id) === String(req.user._id))).map(user => [String(user._id), user]));
    const callerBlockedIds = new Set((req.user.blockedUsers || []).map(id => String(id)));
    const results = profiles.filter(profile =>
      userMap.has(String(profile.user)) && !callerBlockedIds.has(String(profile.user))
    )
      .map(profile => {
        const matchingSkill = skill && (profile.skills || []).find(value => value.toLowerCase() === skill.toLowerCase());
        const relatedSkill = skill && !matchingSkill && (profile.skills || []).find(value => value.toLowerCase().includes(skill.toLowerCase()));
        return {
          ...publicProfile(profile, userMap.get(String(profile.user))),
          matchReason: matchingSkill ? "Exact skill match" : relatedSkill ? "Related skill match" : ""
        };
      });

    if (skill) {
      results.sort((a, b) => {
        const rank = value => value.matchReason === "Exact skill match" ? 2 : value.matchReason === "Related skill match" ? 1 : 0;
        return rank(b) - rank(a) || (b.experienceYears || 0) - (a.experienceYears || 0);
      });
    }
    return res.json({ success: true, experts: results });
  } catch (error) {
    console.error("EXPERT DISCOVERY ERROR:", error.message);
    return fail(res, 500, "Unable to discover experts.");
  }
};

exports.getExpertProfile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.expertId)) return fail(res, 400, "Invalid expert profile ID.");
    const profile = await ExpertProfile.findOne({ _id: req.params.expertId, status: "active" }).lean();
    if (!profile) return fail(res, 404, "Expert profile not found.");
    const user = await User.findOne({
      _id: profile.user, isSuspended: { $ne: true }, deletionScheduledFor: null
    }).select("username avatar bio blockedUsers").lean();
    const callerBlocked = (req.user.blockedUsers || []).some(id => String(id) === String(profile.user));
    const memberBlocked = user && (user.blockedUsers || []).some(id => String(id) === String(req.user._id));
    if (!user || callerBlocked || memberBlocked) return fail(res, 404, "Expert profile not found.");
    return res.json({ success: true, expert: publicProfile(profile, user) });
  } catch (error) {
    console.error("EXPERT PROFILE DETAIL ERROR:", error.message);
    return fail(res, 500, "Unable to load this expert profile.");
  }
};
