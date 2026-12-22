const Post = require("../models/Post");
const User = require("../models/User");
const cloudinary = require("../config/cloudinary");

const Notification =
require("../models/Notification");

const { sendPushNotification } =
require("../services/notificationService");

// CREATE POST


exports.createPost = async (req, res) => {
    try {
        const userId = req.user._id;
        const username = req.user.username;
        const avatar = req.user.avatar;
        const { text } = req.body;
        const files = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : []);

        if (files.length > 5) {
            return res.status(400).json({ success: false, message: "Choose up to 5 photos, or one video." });
        }
        const hasVideo = files.some(file => file.mimetype.startsWith("video/"));
        if (hasVideo && files.length !== 1) {
            return res.status(400).json({ success: false, message: "A video must be uploaded by itself." });
        }
        if (files.some(file => !file.mimetype.startsWith("image/") && !file.mimetype.startsWith("video/"))) {
            return res.status(400).json({ success: false, message: "Only image and video files are allowed." });
        }

        let images = [];
        let image = "";
        let video = "";

        if (hasVideo) {
            const result = await new Promise((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    { resource_type: "video", folder: "2chat-videos" },
                    (error, uploaded) => error ? reject(error) : resolve(uploaded)
                );
                stream.end(files[0].buffer);
            });
            video = result.secure_url;
        } else if (files.length) {
            images = await Promise.all(files.map(file => new Promise((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    { resource_type: "image", folder: "2chat-images" },
                    (error, uploaded) => error ? reject(error) : resolve(uploaded.secure_url)
                );
                stream.end(file.buffer);
            })));
            image = images[0] || "";
        }

        const post = await Post.create({
            userId,
            username,
            avatar,
            text,
            image,
            images,
            video
        });

        return res.json({ success: true, post });
    } catch (err) {
        console.error("CREATE POST ERROR:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to create post."
        });
    }
};

// GET POSTS

exports.getPosts =
async(req,res)=>{

try{

const posts =
await Post.find()
.sort({createdAt:-1});

const userIds = [...new Set(posts.map(post => String(post.userId || "")).filter(Boolean))];
const relatedUsernames = [...new Set(posts.flatMap(post => [
    ...(post.comments || []).flatMap(comment => [
        comment.username,
        ...(comment.replies || []).map(reply => reply.username)
    ])
]).filter(name => typeof name === "string" && name.trim()).map(name => name.trim()))];

const lookup = [];
if (userIds.length) lookup.push({ _id: { $in: userIds } });
if (relatedUsernames.length) lookup.push({ username: { $in: relatedUsernames } });
const badgeUsers = lookup.length
    ? await User.find({ $or: lookup })
        .select("username avatar createdAt verifiedBadgeStatus verifiedBadgeExpiresAt")
        .lean()
    : [];

const usersById = new Map(badgeUsers.map(item => [String(item._id), item]));
const usersByName = new Map(badgeUsers.map(item => [String(item.username || "").toLowerCase(), item]));
const legacyCutoffRaw = process.env.VERIFIED_BADGE_LEGACY_CUTOFF_AT;
const legacyCutoff = legacyCutoffRaw ? new Date(legacyCutoffRaw) : null;
const hasValidLegacyCutoff = Boolean(legacyCutoff && !Number.isNaN(legacyCutoff.getTime()));
const now = new Date();

const isBadgeActive = owner => {
    if (!owner || owner.verifiedBadgeStatus !== "approved") return false;
    const isLegacyEligible = Boolean(
        hasValidLegacyCutoff && owner.createdAt && owner.createdAt < legacyCutoff
    );
    const hasActivePaidBadge = Boolean(
        owner.verifiedBadgeExpiresAt && owner.verifiedBadgeExpiresAt > now
    );
    return isLegacyEligible || hasActivePaidBadge;
};

const publicPosts = posts.map(post => {
    const item = post.toObject();
    const owner = usersById.get(String(post.userId || ""));
    item.verifiedBadgeActive = isBadgeActive(owner);

    item.comments = (item.comments || []).map(comment => {
        const commentUser = usersByName.get(String(comment.username || "").toLowerCase());
        comment.avatar = comment.avatar || (commentUser && commentUser.avatar) || "";
        comment.verifiedBadgeActive = isBadgeActive(commentUser);
        comment.replies = (comment.replies || []).map(reply => {
            const replyUser = usersByName.get(String(reply.username || "").toLowerCase());
            reply.avatar = reply.avatar || (replyUser && replyUser.avatar) || "";
            reply.verifiedBadgeActive = isBadgeActive(replyUser);
            return reply;
        });
        return comment;
    });

    return item;
});

res.json({
success:true,
posts: publicPosts
});

}catch(err){

res.status(500).json({
success:false,
message:err.message
});

}

};

// LIKE POST


exports.likePost = async (req, res) => {
    try {

        const { postId } = req.body;
        const username = req.user.username;

        if (!postId) {
            return res.status(400).json({
                success: false,
                message: "Post ID is required."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        if (post.likes.includes(username)) {

            post.likes = post.likes.filter(
                u => u !== username
            );

        } else {

            post.likes.push(username);

            if (post.username !== username) {
                await Notification.create({
                    receiver: post.username,
                    sender: username,
                    type: "like",
                    postId: post._id,
                    text: username + " liked your post ❤️"
                });
            }
        }

        await post.save();

        return res.json({
            success: true,
            likes: post.likes.length
        });

    } catch (err) {

        console.error("LIKE POST ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to like post."
        });
    }
};
    

// COMMENT POST


exports.commentPost = async (req, res) => {
    try {

        const { postId, text } = req.body;
        const username = req.user.username;

        if (!postId || !text || !text.trim()) {
            return res.status(400).json({
                success: false,
                message: "Post ID and comment text are required."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        if (!post.comments) {
            post.comments = [];
        }

        post.comments.push({
            username,
            text: text.trim()
        });

        await post.save();

        if (post.username !== username) {
            const notificationText =
                username + " commented on your post 💬";

            await Notification.create({
                receiver: post.username,
                sender: username,
                type: "comment",
                postId: post._id,
                text: notificationText
            });

            await sendPushNotification({
                recipientUsername: post.username,
                title: "New Comment",
                body: notificationText,
                data: {
                    type: "comment",
                    postId: post._id.toString()
                }
            });
        }

        return res.json({
            success: true
        });

    } catch (err) {

        console.error("COMMENT POST ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to comment on post."
        });
    }
};


// REPLY TO COMMENT

exports.replyToComment = async (req, res) => {
    try {
        const { postId, commentId, text } = req.body;
        const username = req.user.username;

        if (
            !postId ||
            !commentId ||
            typeof text !== "string" ||
            !text.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Post ID, comment ID and reply text are required."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const comment = post.comments.id(commentId);

        if (!comment) {
            return res.status(404).json({
                success: false,
                message: "Comment not found."
            });
        }

        if (!Array.isArray(comment.replies)) {
            comment.replies = [];
        }

        comment.replies.push({
            username,
            text: text.trim()
        });

        await post.save();

        const commentOwner = comment.username;

        if (commentOwner && commentOwner !== username) {
            const notificationText =
                username + " replied to your comment 💬";

            await Notification.create({
                receiver: commentOwner,
                sender: username,
                type: "reply",
                postId: post._id,
                commentId: comment._id,
                text: notificationText
            });

            await sendPushNotification({
                recipientUsername: commentOwner,
                title: "New Reply",
                body: notificationText,
                data: {
                    type: "reply",
                    postId: post._id.toString(),
                    commentId: comment._id.toString()
                }
            });
        }

        return res.json({
            success: true,
            commentId: comment._id,
            replies: comment.replies
        });

    } catch (err) {
        console.error("REPLY TO COMMENT ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to reply to comment."
        });
    }
};


// DELETE POST


exports.deletePost = async (req, res) => {
    try {

        const { postId } = req.body;
        const userId = req.user._id;

        if (!postId) {
            return res.status(400).json({
                success: false,
                message: "Post ID is required."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        if (post.userId.toString() !== userId.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to delete this post."
            });
        }

        await Post.findByIdAndDelete(postId);

        return res.json({
            success: true,
            message: "Post deleted successfully."
        });

    } catch (err) {

        console.error("DELETE POST ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to delete post."
        });
    }
};
            

// EDIT POST


exports.editPost = async (req, res) => {
    try {

        const { postId, text } = req.body;
        const userId = req.user._id;

        if (!postId || typeof text !== "string" || !text.trim()) {
            return res.status(400).json({
                success: false,
                message: "Post ID and valid text are required."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        if (post.userId.toString() !== userId.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to edit this post."
            });
        }

        post.text = text.trim();

        await post.save();

        return res.json({
            success: true,
            post
        });

    } catch (err) {

        console.error("EDIT POST ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to edit post."
        });
    }
};


// GET MY POSTS


exports.getUserPosts = async (req, res) => {
    try {
        const username = String(
            req.params.username || ""
        ).trim();

        if (!username || username.length > 30) {
            return res.status(400).json({
                success: false,
                message: "Invalid username."
            });
        }

        const posts = await Post.find({
            username,
            isRemoved: { $ne: true },
            moderationStatus: { $nin: ["rejected", "removed"] }
        })
        .sort({ createdAt: -1 })
        .lean();

        return res.json({
            success: true,
            count: posts.length,
            posts
        });

    } catch (err) {
        console.error("GET USER POSTS ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to load user posts."
        });
    }
};


exports.getSinglePost = async (req,res)=>{

try{

const post =
await Post.findById(req.params.id);

if(!post){

return res.json({
success:false,
message:"Post not found"
});

}

res.json({
success:true,
post
});

}catch(err){

res.status(500).json({
success:false,
message:err.message
});

}

};
