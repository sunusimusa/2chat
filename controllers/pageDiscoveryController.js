const mongoose = require("mongoose");
const Page = require("../models/Page");
const PageFollow = require("../models/PageFollow");

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

exports.discoverPages = async (req, res) => {
    try {
        const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
        const category = typeof req.query.category === "string" ? req.query.category.trim().slice(0, 60) : "";
        const pageNumber = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
        const limit = Math.max(1, Math.min(30, Number.parseInt(req.query.limit, 10) || 12));
        const filter = { pageStatus: "active" };

        if (category && category.toLowerCase() !== "all") {
            filter.category = new RegExp("^" + escapeRegex(category) + "$", "i");
        }
        if (query) {
            const pattern = new RegExp(escapeRegex(query), "i");
            filter.$or = [
                { name: pattern },
                { username: pattern },
                { category: pattern },
                { description: pattern }
            ];
        }

        const [pages, total] = await Promise.all([
            Page.find(filter)
                .select("name username category description avatar cover followersCount verificationStatus verificationExpiresAt pageStatus createdAt")
                .sort({ followersCount: -1, createdAt: -1, _id: -1 })
                .skip((pageNumber - 1) * limit)
                .limit(limit)
                .lean(),
            Page.countDocuments(filter)
        ]);

        let followingIds = new Set();
        if (req.user && pages.length) {
            const follows = await PageFollow.find({
                userId: req.user._id,
                pageId: { $in: pages.map(item => item._id) }
            }).select("pageId").lean();
            followingIds = new Set(follows.map(item => String(item.pageId)));
        }

        return res.json({
            success: true,
            pages: pages.map(item => ({
                id: String(item._id),
                name: item.name,
                username: item.username,
                category: item.category,
                description: item.description || "",
                avatar: item.avatar || "",
                cover: item.cover || "",
                followersCount: Number(item.followersCount || 0),
                verificationStatus: item.verificationStatus,
                pageVerified: item.verificationStatus === "approved" && item.pageStatus === "active" && (!item.verificationExpiresAt || new Date(item.verificationExpiresAt) > new Date()),
                isFollowing: followingIds.has(String(item._id))
            })),
            pagination: {
                page: pageNumber,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error("DISCOVER PAGES ERROR:", error);
        return res.status(500).json({ success: false, message: "Could not discover Pages." });
    }
};
