const mongoose = require("mongoose");
const Page = require("../models/Page");
const PageBlock = require("../models/PageBlock");
const PageFollow = require("../models/PageFollow");
const PageReport = require("../models/PageReport");
const PageVerificationPayment = require("../models/PageVerificationPayment");
const paystackService = require("../services/paystackService");
const crypto = require("crypto");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { sendPushNotification } = require("../services/notificationService");
const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");
const { writeAdminAuditLog } = require("../utils/adminAudit");

const MAX_OWNED_PAGES = 5;
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])$/;
const RESERVED_HANDLES = new Set(["admin", "api", "support", "help", "settings", "login", "register", "pages", "page", "www", "2chat"]);

function validId(value) {
    return mongoose.isValidObjectId(value);
}

function cleanText(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function escapeRegex(value) {
    return [...value].map(char => ".*+?^${}()|[]\\".includes(char) ? "\\" + char : char).join("");
}

function pagePublic(page) {
    return {
        id: String(page._id),
        name: page.name,
        username: page.username,
        category: page.category,
        description: page.description,
        avatar: page.avatar,
        cover: page.cover,
        website: page.website,
        contactEmail: page.contactEmail || "",
        phone: page.phone || "",
        country: page.country || "",
        city: page.city || "",
        address: page.address || "",
        socialLinks: page.socialLinks || { facebook: "", instagram: "", tiktok: "", youtube: "" },
        actionButton: page.actionButton || "none",
        pageStatus: page.pageStatus,
        verificationStatus: page.verificationStatus,
        verifiedBadgeActive: page.pageStatus === "active" && page.verificationStatus === "approved" && (!page.verificationExpiresAt || page.verificationExpiresAt > new Date()),
        verificationExpiresAt: page.verificationExpiresAt || null,
        followersCount: page.followersCount,
        createdAt: page.createdAt
    };
}

async function findActivePage(pageId) {
    if (!validId(pageId)) return null;
    return Page.findOne({ _id: pageId, pageStatus: "active" });
}


exports.uploadPageImage = async (req, res) => {
    try {
        const field = req.params.field;
        if (!["avatar", "cover"].includes(field)) {
            return res.status(400).json({ success: false, message: "Choose a valid Page image type." });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: "Choose an image to upload." });
        }
        const page = await Page.findOne({
            _id: req.params.pageId,
            ownerId: req.user._id,
            pageStatus: "active"
        });
        if (!page) {
            return res.status(404).json({ success: false, message: "Active Page not found or you do not own it." });
        }

        const isAvatar = field === "avatar";
        const result = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream({
                folder: isAvatar ? "2chat-pages/avatars" : "2chat-pages/banners",
                resource_type: "image",
                transformation: isAvatar
                    ? [{ width: 512, height: 512, crop: "limit" }, { quality: "auto", fetch_format: "auto" }]
                    : [{ width: 1600, height: 600, crop: "limit" }, { quality: "auto", fetch_format: "auto" }]
            }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
            streamifier.createReadStream(req.file.buffer).pipe(stream);
        });

        if (!result || !result.secure_url) {
            return res.status(502).json({ success: false, message: "Image storage did not return a secure URL." });
        }
        page[field] = result.secure_url;
        await page.save();
        return res.json({
            success: true,
            message: isAvatar ? "Page avatar uploaded." : "Page banner uploaded.",
            page: pagePublic(page)
        });
    } catch (error) {
        console.error("PAGE IMAGE UPLOAD ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not upload Page image." });
    }
};

exports.createPage = async (req, res) => {
    let reservedSlot = false;
    try {
        const name = cleanText(req.body.name, 80);
        const username = cleanText(req.body.username, 30).toLowerCase();
        const category = cleanText(req.body.category, 60);
        const description = cleanText(req.body.description, 2000);

        if (name.length < 2 || category.length < 2) {
            return res.status(400).json({ success: false, message: "Page name and category are required." });
        }
        if (username.length < 3 || !HANDLE_RE.test(username) || RESERVED_HANDLES.has(username)) {
            return res.status(400).json({ success: false, message: "Choose a valid Page username (3–30 letters, numbers, dots, underscores or hyphens). This username may be reserved." });
        }

        // Atomically reserve one of five Page slots. This prevents concurrent requests
        // from creating a sixth Page. Missing counters on legacy users are treated as zero.
        const slot = await User.findOneAndUpdate(
            {
                _id: req.user._id,
                isSuspended: { $ne: true },
                $or: [
                    { pagesOwnedCount: { $lt: MAX_OWNED_PAGES } },
                    { pagesOwnedCount: { $exists: false } }
                ]
            },
            { $inc: { pagesOwnedCount: 1 } },
            { new: true }
        ).select("_id pagesOwnedCount");

        if (!slot) {
            return res.status(409).json({ success: false, code: "PAGE_LIMIT_REACHED", message: "You can own up to five Pages. Delete one of your Pages before creating another." });
        }
        reservedSlot = true;

        const page = await Page.create({
            ownerId: req.user._id,
            name,
            username,
            category,
            description,
            avatar: "",
            cover: "",
            pageStatus: "active",
            verificationStatus: "not_applied"
        });

        reservedSlot = false;
        return res.status(201).json({
            success: true,
            message: "Your Page is active and ready.",
            page: pagePublic(page),
            pagesOwnedCount: slot.pagesOwnedCount
        });
    } catch (error) {
        if (reservedSlot) {
            await User.updateOne({ _id: req.user._id, pagesOwnedCount: { $gt: 0 } }, { $inc: { pagesOwnedCount: -1 } }).catch(() => {});
        }
        if (error && error.code === 11000) {
            return res.status(409).json({ success: false, code: "PAGE_USERNAME_TAKEN", message: "That Page username is already in use." });
        }
        console.error("CREATE PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not create Page." });
    }
};

exports.listMyPages = async (req, res) => {
    try {
        const pages = await Page.find({ ownerId: req.user._id, pageStatus: { $ne: "deleted" } }).sort({ createdAt: -1 }).lean();
        const counter = await User.findById(req.user._id).select("pagesOwnedCount").lean();
        return res.json({ success: true, pages: pages.map(page => ({ ...pagePublic(page), showVerifiedOwnerAssociation: page.showVerifiedOwnerAssociation === true, verificationReason: page.verificationReason || "", verificationLinks: page.verificationLinks || [], verificationSubmittedAt: page.verificationSubmittedAt || null, verificationReviewedAt: page.verificationReviewedAt || null, verificationReviewNote: page.verificationReviewNote || "" })), pagesOwnedCount: counter?.pagesOwnedCount || 0, maxPages: MAX_OWNED_PAGES });
    } catch (error) {
        console.error("LIST MY PAGES ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load your Pages." });
    }
};

exports.getPage = async (req, res) => {
    try {
        const handle = cleanText(req.params.username, 30).toLowerCase();
        const page = await Page.findOne({ username: handle, pageStatus: "active" }).lean();
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        const publicPage = pagePublic(page);
        if (page.showVerifiedOwnerAssociation === true) {
            const owner = await User.findById(page.ownerId)
                .select("verifiedBadgeStatus verifiedBadgeExpiresAt createdAt").lean();
            const legacyCutoffRaw = process.env.VERIFIED_BADGE_LEGACY_CUTOFF_AT;
            const legacyCutoff = legacyCutoffRaw ? new Date(legacyCutoffRaw) : null;
            const hasValidLegacyCutoff = legacyCutoff && !Number.isNaN(legacyCutoff.getTime());
            const isLegacyVerifiedBadgeAccount = Boolean(
                owner && hasValidLegacyCutoff && owner.createdAt && owner.createdAt < legacyCutoff
            );
            const hasActivePaidVerifiedBadge = Boolean(
                owner && owner.verifiedBadgeExpiresAt && owner.verifiedBadgeExpiresAt > new Date()
            );
            publicPage.managedByVerifiedAccount = Boolean(
                owner && owner.verifiedBadgeStatus === "approved" &&
                (isLegacyVerifiedBadgeAccount || hasActivePaidVerifiedBadge)
            );
        } else {
            publicPage.managedByVerifiedAccount = false;
        }
        return res.json({ success: true, page: publicPage });
    } catch (error) {
        console.error("GET PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page." });
    }
};

exports.updatePage = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const allowed = new Set(["name", "username", "category", "description", "website", "contactEmail", "phone", "country", "city", "address", "socialLinks", "actionButton", "showVerifiedOwnerAssociation"]);
        const unknown = Object.keys(req.body || {}).filter(key => !allowed.has(key));
        if (unknown.length) return res.status(400).json({ success: false, message: "Unsupported Page fields: " + unknown.join(", ") });
        const updates = {};
        if (Object.prototype.hasOwnProperty.call(req.body, "name")) {
            const value = cleanText(req.body.name, 80);
            if (value.length < 2) return res.status(400).json({ success: false, message: "Page name must contain at least two characters." });
            updates.name = value;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "username")) {
            const value = cleanText(req.body.username, 30).toLowerCase();
            if (value.length < 3 || !HANDLE_RE.test(value) || RESERVED_HANDLES.has(value)) return res.status(400).json({ success: false, message: "Choose a valid Page username (3–30 characters); this username may be reserved." });
            updates.username = value;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "category")) {
            const value = cleanText(req.body.category, 60);
            if (value.length < 2) return res.status(400).json({ success: false, message: "Page category is required." });
            updates.category = value;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "description")) updates.description = cleanText(req.body.description, 2000);
        for (const field of ["website", "contactEmail", "phone", "country", "city", "address"]) {
            if (!Object.prototype.hasOwnProperty.call(req.body, field)) continue;
            const limits = { website: 2048, contactEmail: 254, phone: 40, country: 80, city: 100, address: 250 };
            const value = cleanText(req.body[field], limits[field]);
            if (field === "website" && value && !/^https?:\/\//i.test(value)) return res.status(400).json({ success: false, message: "Website must start with http:// or https://." });
            if (field === "contactEmail" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return res.status(400).json({ success: false, message: "Enter a valid contact email address." });
            updates[field] = field === "contactEmail" ? value.toLowerCase() : value;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "socialLinks")) {
            const links = req.body.socialLinks;
            if (!links || typeof links !== "object" || Array.isArray(links)) return res.status(400).json({ success: false, message: "Social links must be an object." });
            const allowedLinks = ["facebook", "instagram", "tiktok", "youtube"];
            if (Object.keys(links).some(key => !allowedLinks.includes(key))) return res.status(400).json({ success: false, message: "Unsupported social link." });
            const cleanLinks = {};
            for (const key of allowedLinks) {
                if (links[key] === undefined) continue;
                const value = cleanText(links[key], 2048);
                if (value && !/^https?:\/\//i.test(value)) return res.status(400).json({ success: false, message: key + " link must start with http:// or https://." });
                cleanLinks[key] = value;
            }
            updates.socialLinks = cleanLinks;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "actionButton")) {
            if (!["none", "visit_website", "email", "call"].includes(req.body.actionButton)) return res.status(400).json({ success: false, message: "Choose a valid Page action button." });
            updates.actionButton = req.body.actionButton;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "showVerifiedOwnerAssociation")) {
            if (typeof req.body.showVerifiedOwnerAssociation !== "boolean") {
                return res.status(400).json({ success: false, message: "Verified-account association must be true or false." });
            }
            updates.showVerifiedOwnerAssociation = req.body.showVerifiedOwnerAssociation;
        }
        if (!Object.keys(updates).length) return res.status(400).json({ success: false, message: "No Page changes were provided." });
        const page = await Page.findOneAndUpdate(
            { _id: req.params.pageId, ownerId: req.user._id, pageStatus: "active" },
            { $set: updates },
            { new: true, runValidators: true }
        );
        if (!page) return res.status(404).json({ success: false, message: "Active Page not found or you do not own it." });
        return res.json({ success: true, page: pagePublic(page) });
    } catch (error) {
        if (error && error.code === 11000 && error.keyPattern && error.keyPattern.username) {
            return res.status(409).json({ success: false, code: "PAGE_USERNAME_TAKEN", message: "That Page username is already in use." });
        }
        if (error && error.name === "ValidationError") return res.status(400).json({ success: false, message: "Some Page details are invalid." });
        console.error("UPDATE PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update Page." });
    }
};

exports.deletePage = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const page = await Page.findOneAndUpdate(
            { _id: req.params.pageId, ownerId: req.user._id, pageStatus: { $ne: "deleted" } },
            { $set: { pageStatus: "deleted", deletedAt: new Date() } },
            { new: true }
        );
        if (!page) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });

        await User.updateOne({ _id: req.user._id, pagesOwnedCount: { $gt: 0 } }, { $inc: { pagesOwnedCount: -1 } });
        await PageFollow.deleteMany({ pageId: page._id });
        await PageBlock.updateMany({ pageId: page._id, isActive: true }, { $set: { isActive: false, unblockedAt: new Date(), unblockedBy: req.user._id } });
        return res.json({ success: true, message: "Page deleted. You can now create another Page." });
    } catch (error) {
        console.error("DELETE PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not delete Page." });
    }
};

exports.listPageFollowers = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id });
        if (!page) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });
        const pageNumber = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
        const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 25));
        const [followers, total] = await Promise.all([
            PageFollow.find({ pageId: page._id }).sort({ createdAt: -1 }).skip((pageNumber - 1) * limit).limit(limit)
                .populate("userId", "name username avatar profilePicture").lean(),
            PageFollow.countDocuments({ pageId: page._id })
        ]);
        return res.json({ success: true, followers: followers.filter(x => x.userId).map(x => ({
            id: String(x.userId._id), name: x.userId.name || x.userId.username || "2Chat user",
            username: x.userId.username || "", avatar: x.userId.avatar || x.userId.profilePicture || "",
            followedAt: x.createdAt
        })), total, page: pageNumber, limit });
    } catch (error) {
        console.error("LIST PAGE FOLLOWERS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page followers." });
    }
};

exports.listPageBlocks = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id });
        if (!page) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });
        const blocks = await PageBlock.find({ pageId: page._id, isActive: true }).sort({ blockedAt: -1 })
            .populate("userId", "name username avatar profilePicture").lean();
        return res.json({ success: true, blockedUsers: blocks.filter(x => x.userId).map(x => ({
            id: String(x.userId._id), name: x.userId.name || x.userId.username || "2Chat user",
            username: x.userId.username || "", avatar: x.userId.avatar || x.userId.profilePicture || "",
            reason: x.reason || "", blockedAt: x.blockedAt
        })) });
    } catch (error) {
        console.error("LIST PAGE BLOCKS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load blocked users." });
    }
};

exports.followPage = async (req, res) => {
    try {
        const page = await findActivePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        if (String(page.ownerId) === String(req.user._id)) return res.status(400).json({ success: false, message: "You cannot follow your own Page." });
        const blocked = await PageBlock.exists({ pageId: page._id, userId: req.user._id, isActive: true });
        if (blocked) return res.status(403).json({ success: false, message: "You cannot follow this Page." });
        let created = false;
        try {
            await PageFollow.create({ pageId: page._id, userId: req.user._id });
            await Page.updateOne({ _id: page._id }, { $inc: { followersCount: 1 } });
            created = true;
        } catch (error) {
            if (error.code !== 11000) throw error;
        }
        if (created) {
            try {
                const owner = await User.findById(page.ownerId).select("username notificationsEnabled").lean();
                if (owner?.username && owner.username !== req.user.username && owner.notificationsEnabled !== false) {
                    const text = (req.user.username || "Someone") + " started following your Page " + page.name + ".";
                    await Notification.create({
                        receiver: owner.username, sender: req.user.username || "2Chat user",
                        type: "page_follow", pageId: page._id, pageUsername: page.username, text
                    });
                    await sendPushNotification({
                        recipientUsername: owner.username, title: "New Page follower",
                        body: text,
                        data: { type: "page_follow", pageId: String(page._id), pageUsername: page.username }
                    });
                }
            } catch (notificationError) {
                console.error("PAGE FOLLOW NOTIFICATION ERROR:", notificationError);
            }
        }
        return res.json({ success: true, following: true });
    } catch (error) {
        console.error("FOLLOW PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not follow Page." });
    }
};

exports.unfollowPage = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const removed = await PageFollow.findOneAndDelete({ pageId: req.params.pageId, userId: req.user._id });
        if (removed) await Page.updateOne({ _id: req.params.pageId, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } });
        return res.json({ success: true, following: false });
    } catch (error) {
        console.error("UNFOLLOW PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not unfollow Page." });
    }
};

exports.blockUserOnPage = async (req, res) => {
    try {
        if (!validId(req.params.pageId) || !validId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid Page or user ID." });
        if (String(req.user._id) === String(req.params.userId)) return res.status(400).json({ success: false, message: "You cannot block yourself on your Page." });
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id, pageStatus: "active" });
        if (!page) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });
        const target = await User.findById(req.params.userId).select("_id");
        if (!target) return res.status(404).json({ success: false, message: "User not found." });

        await PageBlock.updateOne(
            { pageId: page._id, userId: target._id },
            { $set: { blockedBy: req.user._id, reason: cleanText(req.body.reason, 500), isActive: true, blockedAt: new Date(), unblockedAt: null, unblockedBy: null } },
            { upsert: true, runValidators: true }
        );
        const removedFollow = await PageFollow.findOneAndDelete({ pageId: page._id, userId: target._id });
        if (removedFollow) {
            await Page.updateOne({ _id: page._id, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } });
        }
        return res.json({ success: true, message: "User blocked on this Page only." });
    } catch (error) {
        console.error("BLOCK USER ON PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not block user on Page." });
    }
};

exports.unblockUserOnPage = async (req, res) => {
    try {
        if (!validId(req.params.pageId) || !validId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid Page or user ID." });
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id });
        if (!page) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });
        const result = await PageBlock.findOneAndUpdate(
            { pageId: page._id, userId: req.params.userId, isActive: true },
            { $set: { isActive: false, unblockedAt: new Date(), unblockedBy: req.user._id } },
            { new: true }
        );
        return res.json({ success: true, unblocked: Boolean(result) });
    } catch (error) {
        console.error("UNBLOCK USER ON PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not unblock user on Page." });
    }
};

exports.reportPage = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const page = await findActivePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        if (String(page.ownerId) === String(req.user._id)) return res.status(400).json({ success: false, message: "You cannot report your own Page." });
        const reasons = ["impersonation", "scam_fraud", "harassment", "hate_speech", "spam", "sexual_content", "violence_threats", "child_safety", "copyright_trademark", "other"];
        if (!reasons.includes(req.body.reason)) return res.status(400).json({ success: false, message: "Choose a valid report reason." });
        const description = cleanText(req.body.description, 2000);
        if (["child_safety", "copyright_trademark", "impersonation"].includes(req.body.reason) && description.length < 10) {
            return res.status(400).json({ success: false, message: "Please provide at least 10 characters of detail for this report." });
        }
        const report = await PageReport.create({ pageId: page._id, reportedBy: req.user._id, reason: req.body.reason, description });
        return res.status(201).json({ success: true, message: "Report submitted for review.", reportId: report._id });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "You already have an open report for this Page." });
        console.error("REPORT PAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not submit Page report." });
    }
};

exports.listAdminPages = async (req, res) => {
    try {
        const pageNumber = Math.max(1, Math.min(Number.parseInt(req.query.page, 10) || 1, 100000));
        const limit = Math.max(1, Math.min(Number.parseInt(req.query.limit, 10) || 25, 100));
        const query = cleanText(req.query.q, 60);
        const status = cleanText(req.query.status, 20);
        const filter = {};
        if (["active", "suspended", "deleted"].includes(status)) filter.pageStatus = status;
        if (query) {
            const escaped = escapeRegex(query);
            filter.$or = [
                { name: { $regex: escaped, $options: "i" } },
                { username: { $regex: escaped, $options: "i" } }
            ];
        }
        const [pages, total] = await Promise.all([
            Page.find(filter)
                .select("name username category ownerId pageStatus verificationStatus followersCount suspendedReason createdAt updatedAt")
                .populate("ownerId", "username")
                .sort({ createdAt: -1, _id: -1 })
                .skip((pageNumber - 1) * limit)
                .limit(limit)
                .lean(),
            Page.countDocuments(filter)
        ]);
        return res.json({
            success: true,
            pages,
            pagination: { page: pageNumber, limit, total, pages: Math.ceil(total / limit) }
        });
    } catch (error) {
        console.error("ADMIN PAGE LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Pages." });
    }
};

exports.adminUpdatePageStatus = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const { action } = req.body;
        const reason = cleanText(req.body.reason, 1000);
        if (!["suspend", "restore"].includes(action)) {
            return res.status(400).json({ success: false, message: "Choose suspend or restore." });
        }
        if (reason.length < 10) {
            return res.status(400).json({ success: false, message: "A reason of at least 10 characters is required." });
        }
        const filter = action === "suspend"
            ? { _id: req.params.pageId, pageStatus: "active" }
            : { _id: req.params.pageId, pageStatus: "suspended" };
        const update = action === "suspend"
            ? { $set: { pageStatus: "suspended", suspendedReason: reason, suspendedUntil: null } }
            : { $set: { pageStatus: "active", suspendedReason: "", suspendedUntil: null } };
        const page = await Page.findOneAndUpdate(filter, update, { new: true });
        if (!page) {
            const exists = await Page.findById(req.params.pageId).select("pageStatus").lean();
            if (!exists) return res.status(404).json({ success: false, message: "Page not found." });
            return res.status(409).json({ success: false, message: "Page status has changed. Refresh before trying again." });
        }
        await writeAdminAuditLog(req, {
            action: "page_" + action,
            targetType: "page",
            targetId: page._id,
            summary: action === "suspend" ? "Admin suspended a Page" : "Admin restored a Page",
            reason,
            metadata: { pageUsername: page.username, source: "page_management" }
        });
        return res.json({ success: true, page: pagePublic(page) });
    } catch (error) {
        console.error("ADMIN PAGE STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update Page status." });
    }
};

exports.applyForPageVerification = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const reason = cleanText(req.body.reason, 1000);
        const links = Array.isArray(req.body.publicLinks)
            ? req.body.publicLinks.map(value => cleanText(value, 2048)).filter(Boolean).slice(0, 5)
            : [];
        if (reason.length < 20) {
            return res.status(400).json({ success: false, message: "Explain why this Page should be verified (at least 20 characters)." });
        }
        for (const link of links) {
            let parsed;
            try { parsed = new URL(link); } catch (_) {
                return res.status(400).json({ success: false, message: "Each supporting link must be a valid URL." });
            }
            if (!["http:", "https:"].includes(parsed.protocol)) {
                return res.status(400).json({ success: false, message: "Only HTTP or HTTPS supporting links are accepted." });
            }
        }
        const page = await Page.findOneAndUpdate(
            {
                _id: req.params.pageId,
                ownerId: req.user._id,
                pageStatus: "active",
                verificationStatus: { $in: ["not_applied", "rejected"] }
            },
            {
                $set: {
                    verificationStatus: "pending",
                    verificationReason: reason,
                    verificationLinks: links,
                    verificationSubmittedAt: new Date(),
                    verificationReviewedBy: null,
                    verificationReviewedAt: null,
                    verificationReviewNote: ""
                }
            },
            { new: true, runValidators: true }
        );
        if (!page) {
            const ownedPage = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id }).select("pageStatus verificationStatus").lean();
            if (!ownedPage) return res.status(404).json({ success: false, message: "Page not found or you do not own it." });
            if (ownedPage.pageStatus !== "active") return res.status(409).json({ success: false, message: "Only active Pages can apply for verification." });
            return res.status(409).json({ success: false, message: "This Page already has a pending or approved verification status." });
        }
        return res.status(201).json({
            success: true,
            message: "Page verification application submitted for review.",
            verificationStatus: page.verificationStatus,
            submittedAt: page.verificationSubmittedAt
        });
    } catch (error) {
        console.error("PAGE VERIFICATION APPLICATION ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not submit Page verification application." });
    }
};

const PAGE_VERIFICATION_PRICE = 5000;
const PAGE_VERIFICATION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

exports.initializePageVerificationPayment = async (req, res) => {
    let lockedPageId = null;
    let previousVerificationStatus = "not_applied";
    let createdPaymentId = null;
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const reason = cleanText(req.body.reason, 1000);
        const links = Array.isArray(req.body.publicLinks) ? req.body.publicLinks.map(value => cleanText(value, 2048)).filter(Boolean).slice(0, 5) : [];
        if (reason.length < 20) return res.status(400).json({ success: false, message: "Explain why this Page should be verified (at least 20 characters)." });
        if (!links.length) return res.status(400).json({ success: false, message: "Paid verification requires at least one public proof link." });
        for (const link of links) {
            let parsed;
            try { parsed = new URL(link); } catch (_) { return res.status(400).json({ success: false, message: "Each proof link must be a valid URL." }); }
            if (!["http:", "https:"].includes(parsed.protocol)) return res.status(400).json({ success: false, message: "Only HTTP or HTTPS proof links are accepted." });
        }
        const now = new Date();
        const page = await Page.findOne({
            _id: req.params.pageId, ownerId: req.user._id, pageStatus: "active",
            $or: [
                { verificationStatus: { $in: ["not_applied", "rejected"] } },
                { verificationStatus: "approved", verificationExpiresAt: { $lte: now } }
            ]
        }).select("name username verificationStatus verificationExpiresAt").lean();
        if (!page) return res.status(409).json({ success: false, message: "This Page is not eligible for a new paid verification request or renewal." });
        const account = await User.findById(req.user._id).select("email").lean();
        if (!account || !account.email) return res.status(400).json({ success: false, message: "A valid account email is required for Paystack." });
        const callbackUrl = process.env.PAGE_VERIFICATION_CALLBACK_URL ||
            (process.env.RENDER_EXTERNAL_URL ? process.env.RENDER_EXTERNAL_URL.replace(/\/$/, "") + "/pages/manage.html" : "");
        if (!callbackUrl) return res.status(503).json({ success: false, message: "Page verification payment callback is not configured. Contact 2Chat support." });

        const previousStatus = page.verificationStatus;
        previousVerificationStatus = previousStatus;
        const locked = await Page.findOneAndUpdate(
            { _id: page._id, ownerId: req.user._id, verificationStatus: previousStatus,
              ...(previousStatus === "approved" ? { verificationExpiresAt: { $lte: now } } : {}) },
            { $set: { verificationStatus: "payment_pending", verificationReason: reason, verificationLinks: links,
                verificationSubmittedAt: now, verificationReviewedBy: null, verificationReviewedAt: null,
                verificationReviewNote: "" } },
            { new: true }
        );
        if (!locked) return res.status(409).json({ success: false, message: "Another verification request is already in progress." });
        lockedPageId = String(page._id);

        const reference = "2CHAT-PAGE-VERIFY-" + Date.now() + "-" + crypto.randomBytes(5).toString("hex").toUpperCase();
        const payment = await PageVerificationPayment.create({
            userId: req.user._id, pageId: page._id, reference, amount: PAGE_VERIFICATION_PRICE,
            currency: "NGN", status: "pending", evidenceReason: reason, evidenceLinks: links
        });
        createdPaymentId = payment._id;
        const checkout = await paystackService.initializePaystackTransaction({
            email: account.email, amount: PAGE_VERIFICATION_PRICE, currency: "NGN", reference, callbackUrl,
            metadata: { purpose: "page_verification", userId: String(req.user._id), pageId: String(page._id), paymentId: String(payment._id) }
        });
        payment.authorizationUrl = checkout.authorization_url;
        await payment.save();
        return res.status(201).json({ success: true, payment: { reference, authorizationUrl: checkout.authorization_url, amount: PAGE_VERIFICATION_PRICE, currency: "NGN" } });
    } catch (error) {
        if (createdPaymentId) await PageVerificationPayment.updateOne({ _id: createdPaymentId, status: "pending" }, { $set: { status: "failed" } }).catch(() => {});
        if (lockedPageId) await Page.updateOne({ _id: lockedPageId, ownerId: req.user._id, verificationStatus: "payment_pending" },
            { $set: { verificationStatus: previousVerificationStatus } }).catch(() => {});
        console.error("PAGE VERIFICATION PAYMENT INITIALIZE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not initialize Page verification payment." });
    }
};

exports.verifyPageVerificationPayment = async (req, res) => {
    try {
        const reference = cleanText(req.body.reference, 160);
        if (!reference) return res.status(400).json({ success: false, message: "Payment reference is required." });

        const payment = await PageVerificationPayment.findOne({ reference, userId: req.user._id });
        if (!payment) return res.status(404).json({ success: false, message: "Page verification payment not found." });
        if (payment.status === "paid") {
            return res.json({ success: true, message: "Page verification is already active.", expiresAt: payment.periodEndsAt });
        }

        const transaction = await paystackService.verifyPaystackTransaction(reference);
        if (!transaction || transaction.status !== "success" || Number(transaction.amount) !== PAGE_VERIFICATION_PRICE * 100 ||
            String(transaction.currency).toUpperCase() !== "NGN" || String(transaction.reference) !== reference) {
            return res.status(400).json({ success: false, message: "Paystack could not confirm the exact ₦5,000 payment." });
        }

        // A processing payment is deliberately retryable. Never convert it to "failed"
        // after Paystack has confirmed payment: Page activation and payment persistence
        // are separate writes and either may need safe reconciliation on a later request.
        let claimed = payment;
        if (payment.status === "pending") {
            const now = new Date();
            const endsAt = new Date(now.getTime() + PAGE_VERIFICATION_DURATION_MS);
            claimed = await PageVerificationPayment.findOneAndUpdate(
                { _id: payment._id, status: "pending" },
                { $set: {
                    status: "processing",
                    transactionId: String(transaction.id || ""),
                    paidAt: transaction.paid_at ? new Date(transaction.paid_at) : now,
                    periodStartsAt: now,
                    periodEndsAt: endsAt
                } },
                { new: true }
            );
            if (!claimed) {
                const latest = await PageVerificationPayment.findById(payment._id).lean();
                if (latest && latest.status === "paid") {
                    return res.json({ success: true, message: "Page verification is already active.", expiresAt: latest.periodEndsAt });
                }
                if (!latest || latest.status !== "processing") {
                    return res.status(409).json({ success: false, message: "This payment cannot be processed in its current state." });
                }
                claimed = latest;
            }
        } else if (payment.status !== "processing") {
            return res.status(409).json({ success: false, message: "This payment cannot be processed in its current state." });
        }

        // Recover legacy/incomplete processing records without changing the period
        // once it has been established. Concurrent retries converge on the stored dates.
        if (!claimed.periodStartsAt || !claimed.periodEndsAt) {
            const now = new Date();
            const endsAt = new Date(now.getTime() + PAGE_VERIFICATION_DURATION_MS);
            claimed = await PageVerificationPayment.findOneAndUpdate(
                { _id: claimed._id, status: "processing", periodStartsAt: null, periodEndsAt: null },
                { $set: {
                    transactionId: String(transaction.id || ""),
                    paidAt: transaction.paid_at ? new Date(transaction.paid_at) : now,
                    periodStartsAt: now,
                    periodEndsAt: endsAt
                } },
                { new: true }
            );
            if (!claimed) claimed = await PageVerificationPayment.findById(payment._id).lean();
        }

        if (!claimed || !claimed.periodStartsAt || !claimed.periodEndsAt) {
            return res.status(409).json({ success: false, message: "Payment is confirmed and awaiting safe recovery. Please retry shortly." });
        }

        const verifiedPage = await Page.findOneAndUpdate(
            {
                _id: claimed.pageId,
                ownerId: req.user._id,
                pageStatus: "active",
                $or: [
                    { verificationStatus: "payment_pending" },
                    { verificationStatus: "approved", verificationExpiresAt: claimed.periodEndsAt }
                ]
            },
            { $set: {
                verificationStatus: "approved",
                verificationExpiresAt: claimed.periodEndsAt,
                verificationReviewedBy: null,
                verificationReviewedAt: claimed.periodStartsAt,
                verificationReviewNote: "Automatically approved after Paystack confirmed the ₦5,000 payment and required public evidence was submitted."
            } },
            { new: true }
        );

        if (!verifiedPage) {
            // Keep "processing" so a transient database/Page-state issue can be retried.
            return res.status(409).json({ success: false, message: "Payment is confirmed, but the Page could not yet be activated. Retry verification or contact 2Chat support." });
        }

        const paid = await PageVerificationPayment.findOneAndUpdate(
            { _id: claimed._id, status: "processing" },
            { $set: { status: "paid" } },
            { new: true }
        );
        if (!paid) {
            const latest = await PageVerificationPayment.findById(claimed._id).lean();
            if (!latest || latest.status !== "paid") {
                return res.status(503).json({ success: false, message: "Page is active; payment confirmation is being reconciled. Please retry shortly." });
            }
        }

        return res.json({
            success: true,
            message: "Payment confirmed. Page verification is active for 30 days.",
            expiresAt: claimed.periodEndsAt
        });
    } catch (error) {
        console.error("PAGE VERIFICATION PAYMENT VERIFY ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not verify Page verification payment. If Paystack charged you, retry verification before starting another payment." });
    }
};

exports.listPageVerificationApplications = async (req, res) => {
    try {
        const applications = await Page.find({ verificationStatus: "pending", pageStatus: { $ne: "deleted" } })
            .select("name username category description website ownerId verificationReason verificationLinks verificationStatus verificationSubmittedAt createdAt")
            .populate("ownerId", "username email")
            .sort({ verificationSubmittedAt: 1, _id: 1 })
            .limit(100)
            .lean();
        return res.json({ success: true, applications });
    } catch (error) {
        console.error("ADMIN PAGE VERIFICATION LIST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page verification applications." });
    }
};

exports.reviewPageVerification = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const status = req.body.status;
        const reviewNote = cleanText(req.body.reviewNote, 500);
        if (!["approved", "rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Choose approved or rejected." });
        }
        if (reviewNote.length < 10) {
            return res.status(400).json({ success: false, message: "A review explanation of at least 10 characters is required." });
        }
        const reviewFilter = {
            _id: req.params.pageId,
            pageStatus: status === "approved" ? "active" : { $ne: "deleted" },
            verificationStatus: "pending"
        };
        const page = await Page.findOneAndUpdate(
            reviewFilter,
            {
                $set: {
                    verificationStatus: status,
                    verificationReviewedBy: req.admin._id,
                    verificationReviewedAt: new Date(),
                    verificationReviewNote: reviewNote
                }
            },
            { new: true }
        );
        if (!page) {
            const exists = await Page.findById(req.params.pageId).select("pageStatus verificationStatus").lean();
            if (!exists) return res.status(404).json({ success: false, message: "Page not found." });
            return res.status(409).json({ success: false, message: "This application is no longer pending. Refresh the list." });
        }
        await writeAdminAuditLog(req, {
            action: "page_verification_" + status,
            targetType: "page",
            targetId: page._id,
            summary: "Admin " + status + " a Page verification application",
            reason: reviewNote,
            metadata: { pageUsername: page.username, source: "page_verification" }
        });
        return res.json({ success: true, message: "Page verification " + status + ".", page: pagePublic(page) });
    } catch (error) {
        console.error("ADMIN PAGE VERIFICATION REVIEW ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not review Page verification application." });
    }
};

exports.listPageReports = async (req, res) => {
    try {
        const reports = await PageReport.find({ status: { $in: ["pending", "reviewed"] } })
            .populate("pageId", "name username pageStatus ownerId")
            .populate("reportedBy", "username")
            .sort({ createdAt: 1 }).limit(200).lean();
        return res.json({ success: true, reports });
    } catch (error) {
        console.error("LIST PAGE REPORTS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page reports." });
    }
};

exports.moderatePageReport = async (req, res) => {
    try {
        if (!validId(req.params.reportId)) return res.status(400).json({ success: false, message: "Invalid report ID." });
        const { action } = req.body;
        const note = cleanText(req.body.reason, 1000);
        if (!["dismiss", "warn", "suspend", "restore"].includes(action)) return res.status(400).json({ success: false, message: "Invalid moderation action." });
        if (note.length < 10) return res.status(400).json({ success: false, message: "A decision reason of at least 10 characters is required." });

        const report = await PageReport.findOne({ _id: req.params.reportId, isOpen: true });
        if (!report) return res.status(404).json({ success: false, message: "Open report not found. It may already have been reviewed." });
        let page = await Page.findById(report.pageId);
        if (!page || page.pageStatus === "deleted") {
            return res.status(409).json({ success: false, message: "This Page has been deleted and cannot be moderated." });
        }

        let status = "reviewed";
        let event = "report_dismissed";
        if (action === "dismiss") {
            status = "dismissed";
            event = "report_dismissed";
        } else if (action === "warn") {
            status = "action_taken";
            event = "page_warned";
        } else if (action === "suspend") {
            page = await Page.findOneAndUpdate(
                { _id: page._id, pageStatus: { $ne: "deleted" } },
                { $set: { pageStatus: "suspended", suspendedReason: note, suspendedUntil: null } },
                { new: true }
            );
            if (!page) return res.status(409).json({ success: false, message: "Page could not be suspended because its status changed." });
            status = "action_taken";
            event = "page_suspended";
        } else if (action === "restore") {
            page = await Page.findOneAndUpdate(
                { _id: page._id, pageStatus: "suspended" },
                { $set: { pageStatus: "active", suspendedReason: "", suspendedUntil: null } },
                { new: true }
            );
            if (!page) return res.status(409).json({ success: false, message: "This Page is not currently suspended, so it cannot be restored." });
            status = "action_taken";
            event = "page_restored";
        }

        report.status = status;
        report.isOpen = false;
        report.adminNote = note;
        report.reviewedBy = req.admin._id;
        report.reviewedAt = new Date();
        report.actionHistory.push({ action: event, reason: note, performedBy: req.admin._id });
        await report.save();

        await writeAdminAuditLog(req, {
            action: "page_" + action,
            targetType: "page",
            targetId: page._id,
            summary: "Page moderation action: " + action,
            reason: note,
            metadata: { reportId: String(report._id), pageUsername: page.username }
        });
        return res.json({ success: true, message: "Page report reviewed.", reportStatus: report.status, pageStatus: page.pageStatus });
    } catch (error) {
        console.error("MODERATE PAGE REPORT ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not moderate Page report." });
    }
};
