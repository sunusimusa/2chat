const mongoose = require("mongoose");
const Page = require("../models/Page");
const PageFollow = require("../models/PageFollow");
const PageNotificationPreference = require("../models/PageNotificationPreference");
const PageBlock = require("../models/PageBlock");
const PagePost = require("../models/PagePost");
const PagePostComment = require("../models/PagePostComment");
const cloudinary = require("../config/cloudinary");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { sendPushNotification } = require("../services/notificationService");

const validId = value => mongoose.isValidObjectId(value);
const blocked = (pageId, userId) => PageBlock.exists({ pageId, userId, isActive: true });

async function activePage(pageId) {
    if (!validId(pageId)) return null;
    return Page.findOne({ _id: pageId, pageStatus: "active" });
}
function postPublic(post, currentUserId) {
    const likes = Array.isArray(post.likes) ? post.likes : [];
    return {
        id: String(post._id),
        pageId: String(post.pageId),
        text: post.text || "",
        mediaUrl: post.mediaUrl || "",
        mediaType: post.mediaType || "none",
        likesCount: likes.length,
        likedByMe: Boolean(currentUserId && likes.some(id => String(id) === String(currentUserId))),
        commentCount: Number(post.commentCount || 0),
        shareCount: Number(post.shareCount || 0),
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        pinnedAt: post.pinnedAt || null
    };
}

exports.getPageNotificationPreference = async (req, res) => {
    try {
        const page = await activePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        const userId = req.user._id;
        const [following, isBlocked] = await Promise.all([
            PageFollow.exists({ pageId: page._id, userId }),
            blocked(page._id, userId)
        ]);
        if (!following || isBlocked) return res.status(403).json({ success: false, message: "Follow this Page to manage its notifications." });
        const preference = await PageNotificationPreference.findOne({ pageId: page._id, userId }).select("enabled").lean();
        return res.json({ success: true, enabled: preference ? preference.enabled !== false : true });
    } catch (error) {
        console.error("GET PAGE NOTIFICATION PREFERENCE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page notification settings." });
    }
};

exports.updatePageNotificationPreference = async (req, res) => {
    try {
        const page = await activePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        const userId = req.user._id;
        const [following, isBlocked] = await Promise.all([
            PageFollow.exists({ pageId: page._id, userId }),
            blocked(page._id, userId)
        ]);
        if (!following || isBlocked) return res.status(403).json({ success: false, message: "Follow this Page to manage its notifications." });
        if (typeof req.body.enabled !== "boolean") return res.status(400).json({ success: false, message: "Notification setting must be true or false." });
        const preference = await PageNotificationPreference.findOneAndUpdate(
            { pageId: page._id, userId },
            { $set: { enabled: req.body.enabled } },
            { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
        );
        return res.json({ success: true, enabled: preference.enabled });
    } catch (error) {
        console.error("UPDATE PAGE NOTIFICATION PREFERENCE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update Page notification settings." });
    }
};

exports.getPageInsights = async (req, res) => {
    try {
        if (!validId(req.params.pageId)) return res.status(400).json({ success: false, message: "Invalid Page ID." });
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id, pageStatus: "active" }).select("_id followersCount");
        if (!page) return res.status(404).json({ success: false, message: "Active Page not found or you do not own it." });

        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const [followers, newFollowers30d, posts, recentPosts, engagement, comments] = await Promise.all([
            PageFollow.countDocuments({ pageId: page._id }),
            PageFollow.countDocuments({ pageId: page._id, createdAt: { $gte: since } }),
            PagePost.countDocuments({ pageId: page._id, status: "published" }),
            PagePost.countDocuments({ pageId: page._id, status: "published", createdAt: { $gte: since } }),
            PagePost.aggregate([
                { $match: { pageId: page._id, status: "published" } },
                { $group: {
                    _id: null,
                    likes: { $sum: { $size: { $ifNull: ["$likes", []] } } },
                    shares: { $sum: { $ifNull: ["$shareCount", 0] } }
                } }
            ]),
            PagePostComment.countDocuments({ pageId: page._id, status: "visible" })
        ]);
        const totals = engagement[0] || { likes: 0, shares: 0 };
        return res.json({
            success: true,
            periodDays: 30,
            generatedAt: new Date().toISOString(),
            metrics: {
                followers,
                followersGained30d: newFollowers30d,
                posts,
                postsPublished30d: recentPosts,
                likes: Number(totals.likes || 0),
                comments,
                shares: Number(totals.shares || 0)
            }
        });
    } catch (error) {
        console.error("PAGE INSIGHTS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page insights." });
    }
};

exports.getPageAccess = async (req, res) => {
    try {
        const page = await activePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        const userId = req.user._id;
        const [isOwner, isFollowing, isBlocked, preference] = await Promise.all([
            Promise.resolve(String(page.ownerId) === String(userId)),
            PageFollow.exists({ pageId: page._id, userId }),
            blocked(page._id, userId),
            PageNotificationPreference.findOne({ pageId: page._id, userId }).select("enabled").lean()
        ]);
        return res.json({ success: true, isOwner, isFollowing: Boolean(isFollowing), isBlocked: Boolean(isBlocked), pageNotificationsEnabled: preference ? preference.enabled !== false : true });
    } catch (error) {
        console.error("PAGE ACCESS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page access." });
    }
};

exports.listPublicPageFeed = async (req, res) => {
    try {
        const pageNumber = Math.max(1, Math.min(Number.parseInt(req.query.page, 10) || 1, 100000));
        const limit = Math.max(1, Math.min(Number.parseInt(req.query.limit, 10) || 12, 30));
        const userId = req.user?._id || null;
        const [blockedPages, followedPages] = userId
            ? await Promise.all([
                PageBlock.find({ userId, isActive: true }).select("pageId").lean(),
                PageFollow.find({ userId }).select("pageId").lean()
            ])
            : [[], []];
        const blockedPageIds = blockedPages.map(item => item.pageId);
        const followedPageIds = new Set(followedPages.map(item => String(item.pageId)));
        const pipeline = [
            { $match: { status: "published" } },
            { $sort: { createdAt: -1, _id: -1 } },
            { $lookup: { from: "pages", localField: "pageId", foreignField: "_id", as: "page" } },
            { $unwind: "$page" },
            { $match: { "page.pageStatus": "active", ...(blockedPageIds.length ? { "page._id": { $nin: blockedPageIds } } : {}) } },
            { $facet: {
                items: [
                    { $skip: (pageNumber - 1) * limit },
                    { $limit: limit },
                    { $project: {
                        _id: 1, pageId: 1, text: 1, mediaUrl: 1, mediaType: 1,
                        commentCount: 1, shareCount: 1, createdAt: 1, pinnedAt: 1,
                        likesCount: { $size: { $ifNull: ["$likes", []] } },
                        likedByMe: userId ? { $in: [userId, { $ifNull: ["$likes", []] }] } : { $literal: false },
                        pageName: "$page.name", pageUsername: "$page.username",
                        pageAvatar: "$page.avatar", pageVerified: {
                            $and: [
                                { $eq: ["$page.verificationStatus", "approved"] },
                                { $eq: ["$page.pageStatus", "active"] },
                                { $or: [
                                    { $eq: [{ $ifNull: ["$page.verificationExpiresAt", null] }, null] },
                                    { $gt: ["$page.verificationExpiresAt", new Date()] }
                                ] }
                            ]
                        }
                    } }
                ],
                total: [{ $count: "count" }]
            } }
        ];
        const [result] = await PagePost.aggregate(pipeline);
        const items = result?.items || [];
        const total = result?.total?.[0]?.count || 0;
        return res.json({
            success: true,
            posts: items.map(post => ({
                id: String(post._id), pageId: String(post.pageId),
                text: post.text || "", mediaUrl: post.mediaUrl || "", mediaType: post.mediaType || "none",
                likesCount: Number(post.likesCount || 0), likedByMe: Boolean(post.likedByMe),
                commentCount: Number(post.commentCount || 0), shareCount: Number(post.shareCount || 0),
                createdAt: post.createdAt, pinnedAt: post.pinnedAt || null,
                page: { name: post.pageName, username: post.pageUsername, avatar: post.pageAvatar || "", verifiedBadgeActive: Boolean(post.pageVerified), isFollowing: followedPageIds.has(String(post.pageId)) }
            })),
            pagination: { page: pageNumber, limit, total, pages: Math.ceil(total / limit) }
        });
    } catch (error) {
        console.error("PUBLIC PAGE FEED ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page posts." });
    }
};

exports.listPagePosts = async (req, res) => {
    try {
        const page = await activePage(req.params.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        const pageNumber = Math.max(1, Math.min(Number.parseInt(req.query.page, 10) || 1, 100000));
        const limit = Math.max(1, Math.min(Number.parseInt(req.query.limit, 10) || 10, 30));
        const posts = await PagePost.find({ pageId: page._id, status: "published" })
            .sort({ pinnedAt: -1, createdAt: -1, _id: -1 }).skip((pageNumber - 1) * limit).limit(limit).lean();
        const total = await PagePost.countDocuments({ pageId: page._id, status: "published" });
        const userId = req.user?._id || null;
        return res.json({
            success: true,
            posts: posts.map(post => postPublic(post, userId)),
            pagination: { page: pageNumber, limit, total, pages: Math.ceil(total / limit) }
        });
    } catch (error) {
        console.error("LIST PAGE POSTS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load Page posts." });
    }
};

exports.createPagePost = async (req, res) => {
    try {
        const page = await Page.findOne({ _id: req.params.pageId, ownerId: req.user._id, pageStatus: "active" });
        if (!page) return res.status(404).json({ success: false, message: "Active Page not found or you do not own it." });
        const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
        if (text.length > 5000) return res.status(400).json({ success: false, message: "Post text cannot exceed 5,000 characters." });
        let mediaUrl = "", mediaType = "none";
        if (req.file) {
            const allowed = {
                "image/jpeg": "image", "image/png": "image", "image/webp": "image",
                "video/mp4": "video", "video/webm": "video", "video/quicktime": "video"
            };
            mediaType = allowed[req.file.mimetype] || "none";
            if (mediaType === "none") return res.status(400).json({ success: false, message: "Use JPG, PNG, WEBP, MP4, WEBM or MOV media." });
            const { fileTypeFromBuffer } = await import("file-type");
            const detected = await fileTypeFromBuffer(req.file.buffer);
            const validDetected = detected && (
                (mediaType === "image" && ["image/jpeg", "image/png", "image/webp"].includes(detected.mime)) ||
                (mediaType === "video" && ["video/mp4", "video/webm", "video/quicktime"].includes(detected.mime))
            );
            if (!validDetected || detected.mime !== req.file.mimetype) {
                return res.status(400).json({ success: false, message: "The uploaded file content does not match its media type." });
            }
            const uploaded = await new Promise((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream({
                    folder: mediaType === "image" ? "2chat-page-posts/images" : "2chat-page-posts/videos",
                    resource_type: mediaType === "image" ? "image" : "video",
                    ...(mediaType === "image" ? { transformation: [{ quality: "auto", fetch_format: "auto" }] } : {})
                }, (error, result) => error ? reject(error) : resolve(result));
                stream.end(req.file.buffer);
            });
            if (!uploaded || !uploaded.secure_url) throw new Error("Media storage did not return a secure URL.");
            mediaUrl = uploaded.secure_url;
        }
        if (!text && !mediaUrl) return res.status(400).json({ success: false, message: "Write something or attach a photo/video." });
        const post = await PagePost.create({ pageId: page._id, authorId: req.user._id, text, mediaUrl, mediaType });
        // Best-effort notifications: never fail a post that has already been saved.
        try {
            const follows = await PageFollow.find({ pageId: page._id }).select("userId").lean();
            const followerIds = [...new Set(follows.map(item => String(item.userId)))].filter(id => id !== String(req.user._id));
            if (followerIds.length) {
                const blocks = await PageBlock.find({ pageId: page._id, userId: { $in: followerIds }, isActive: true }).select("userId").lean();
                const blockedIds = new Set(blocks.map(item => String(item.userId)));
                const optedOut = await PageNotificationPreference.find({ pageId: page._id, userId: { $in: followerIds }, enabled: false }).select("userId").lean();
                const optedOutIds = new Set(optedOut.map(item => String(item.userId)));
                const recipients = await User.find({
                    _id: { $in: followerIds.filter(id => !blockedIds.has(id) && !optedOutIds.has(id)) },
                    isSuspended: { $ne: true }, deletionScheduledFor: null, notificationsEnabled: { $ne: false }
                }).select("_id username");
                if (recipients.length) {
                    await Notification.insertMany(recipients.map(user => ({
                        receiver: user.username, sender: page.username, type: "page_post",
                        pageId: page._id, pageUsername: page.username, pagePostId: post._id, text: page.name + " shared a new post."
                    })), { ordered: false });
                    await Promise.allSettled(recipients.map(user => sendPushNotification({
                        recipientUsername: user.username, title: page.name,
                        body: "Shared a new post on 2Chat.",
                        data: { type: "page_post", pageUsername: page.username, pageId: String(page._id), pagePostId: String(post._id) }
                    })));
                }
            }
        } catch (notificationError) {
            console.error("PAGE POST NOTIFICATION ERROR:", notificationError);
        }
        return res.status(201).json({ success: true, post: postPublic(post, req.user._id) });
    } catch (error) {
        console.error("CREATE PAGE POST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not publish this Page post." });
    }
};

exports.togglePagePostLike = async (req, res) => {
    try {
        if (!validId(req.params.postId)) return res.status(400).json({ success: false, message: "Invalid post ID." });
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" });
        if (!post) return res.status(404).json({ success: false, message: "Post not found." });
        const page = await activePage(post.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        if (await blocked(page._id, req.user._id)) return res.status(403).json({ success: false, message: "You cannot interact with this Page." });
        const alreadyLiked = post.likes.some(id => String(id) === String(req.user._id));
        if (alreadyLiked) post.likes.pull(req.user._id);
        else post.likes.addToSet(req.user._id);
        await post.save();
        if (!alreadyLiked && String(page.ownerId) !== String(req.user._id)) {
            try {
                const owner = await User.findById(page.ownerId).select("username notificationsEnabled").lean();
                if (owner?.username && owner.notificationsEnabled !== false) {
                    const text = (req.user.username || "Someone") + " liked a post on your Page " + page.name + ".";
                    await Notification.create({
                        receiver: owner.username, sender: req.user.username || "2Chat user",
                        type: "page_like", pageId: page._id, pageUsername: page.username, pagePostId: post._id, text
                    });
                    await sendPushNotification({
                        recipientUsername: owner.username, title: "New Page post like", body: text,
                        data: { type: "page_like", pageId: String(page._id), pageUsername: page.username, pagePostId: String(post._id) }
                    });
                }
            } catch (notificationError) {
                console.error("PAGE POST LIKE NOTIFICATION ERROR:", notificationError);
            }
        }
        return res.json({ success: true, liked: !alreadyLiked, likesCount: post.likes.length });
    } catch (error) {
        console.error("PAGE POST LIKE ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update reaction." });
    }
};

exports.addPagePostComment = async (req, res) => {
    try {
        const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
        if (!text || text.length > 2000) return res.status(400).json({ success: false, message: "Comment must contain 1–2,000 characters." });
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" });
        if (!post) return res.status(404).json({ success: false, message: "Post not found." });
        const page = await activePage(post.pageId);
        if (!page) return res.status(404).json({ success: false, message: "Page not found." });
        if (await blocked(page._id, req.user._id)) return res.status(403).json({ success: false, message: "You cannot interact with this Page." });
        const parentId = req.body.parentId || null;
        if (parentId) {
            if (!validId(parentId)) return res.status(400).json({ success: false, message: "Invalid parent comment." });
            const parent = await PagePostComment.findOne({ _id: parentId, postId: post._id, status: "visible" });
            if (!parent) return res.status(404).json({ success: false, message: "Comment to reply to was not found." });
        }
        const comment = await PagePostComment.create({ postId: post._id, pageId: page._id, userId: req.user._id, text, parentId });
        await PagePost.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } });
        const populated = await PagePostComment.findById(comment._id).populate("userId", "username avatar profilePicture").lean();
        if (String(page.ownerId) !== String(req.user._id)) {
            try {
                const owner = await User.findById(page.ownerId).select("username notificationsEnabled").lean();
                if (owner?.username && owner.notificationsEnabled !== false) {
                    const text = (req.user.username || "Someone") + " commented on a post on your Page " + page.name + ".";
                    await Notification.create({
                        receiver: owner.username, sender: req.user.username || "2Chat user",
                        type: "page_comment", pageId: page._id, pageUsername: page.username,
                        pagePostId: post._id, commentId: comment._id, text
                    });
                    await sendPushNotification({
                        recipientUsername: owner.username, title: "New Page post comment", body: text,
                        data: { type: "page_comment", pageId: String(page._id), pageUsername: page.username, pagePostId: String(post._id) }
                    });
                }
            } catch (notificationError) {
                console.error("PAGE POST COMMENT NOTIFICATION ERROR:", notificationError);
            }
        }
        return res.status(201).json({ success: true, comment: {
            id: String(populated._id), parentId: populated.parentId ? String(populated.parentId) : null,
            text: populated.text, username: populated.userId?.username || "2Chat user",
            avatar: populated.userId?.avatar || populated.userId?.profilePicture || "", createdAt: populated.createdAt
        }, commentCount: post.commentCount + 1 });
    } catch (error) {
        console.error("PAGE POST COMMENT ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not add comment." });
    }
};

exports.listPagePostComments = async (req, res) => {
    try {
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" }).select("_id pageId");
        if (!post) return res.status(404).json({ success: false, message: "Post not found." });
        if (!await activePage(post.pageId)) return res.status(404).json({ success: false, message: "Page not found." });
        const comments = await PagePostComment.find({ postId: post._id, status: "visible" })
            .populate("userId", "username avatar profilePicture")
            .sort({ createdAt: 1 }).limit(200).lean();
        return res.json({ success: true, comments: comments.map(item => ({
            id: String(item._id), parentId: item.parentId ? String(item.parentId) : null,
            text: item.text, username: item.userId?.username || "2Chat user",
            avatar: item.userId?.avatar || item.userId?.profilePicture || "", createdAt: item.createdAt
        })) });
    } catch (error) {
        console.error("LIST PAGE POST COMMENTS ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not load comments." });
    }
};

exports.sharePagePost = async (req, res) => {
    try {
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" });
        if (!post || !await activePage(post.pageId)) return res.status(404).json({ success: false, message: "Post not found." });
        post.shareCount += 1;
        await post.save();
        const page = await Page.findById(post.pageId).select("username");
        const shareUrl = "/pages/view.html?username=" + encodeURIComponent(page.username) + "&post=" + encodeURIComponent(String(post._id));
        return res.json({ success: true, shareCount: post.shareCount, shareUrl });
    } catch (error) {
        console.error("SHARE PAGE POST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not share this post." });
    }
};

exports.togglePagePostPin = async (req, res) => {
    try {
        if (!validId(req.params.postId)) return res.status(400).json({ success: false, message: "Invalid post ID." });
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" });
        if (!post) return res.status(404).json({ success: false, message: "Published post not found." });
        const page = await Page.findOne({ _id: post.pageId, ownerId: req.user._id, pageStatus: "active" });
        if (!page) return res.status(403).json({ success: false, message: "Only this Page owner can pin its posts." });

        if (post.pinnedAt) {
            post.pinnedAt = null;
            await post.save();
            return res.json({ success: true, pinned: false, pinnedAt: null, message: "Post unpinned." });
        }

        await PagePost.updateMany(
            { pageId: page._id, status: "published", _id: { $ne: post._id }, pinnedAt: { $ne: null } },
            { $set: { pinnedAt: null } }
        );
        post.pinnedAt = new Date();
        await post.save();
        return res.json({ success: true, pinned: true, pinnedAt: post.pinnedAt, message: "Post pinned to the top of this Page." });
    } catch (error) {
        console.error("TOGGLE PAGE POST PIN ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not update the pinned post." });
    }
};

exports.deletePagePost = async (req, res) => {
    try {
        const post = await PagePost.findOne({ _id: req.params.postId, status: "published" });
        if (!post) return res.status(404).json({ success: false, message: "Post not found." });
        const page = await Page.findOne({ _id: post.pageId, ownerId: req.user._id, pageStatus: "active" });
        if (!page) return res.status(403).json({ success: false, message: "Only the Page owner can remove this post." });
        post.status = "removed";
        await post.save();
        return res.json({ success: true, message: "Page post removed." });
    } catch (error) {
        console.error("DELETE PAGE POST ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not remove this post." });
    }
};
