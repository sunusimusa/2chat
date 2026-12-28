const Status = require("../models/Status");
const User = require("../models/User");
const { validateStatusMedia } = require("../utils/statusMediaValidation");

async function storeStatusMedia(dataUri, validation, userId) {
    const { uploadBufferToB2, makeB2ObjectKey } = require("../config/backblaze");
    const extensionByMime = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/webp": "webp",
        "video/mp4": "mp4",
        "video/webm": "webm"
    };
    const extension = extensionByMime[validation.mimeType];
    if (!extension) throw new Error("Unsupported status media format.");
    const payload = dataUri.slice(dataUri.indexOf(",") + 1);
    const buffer = Buffer.from(payload, "base64");
    const key = makeB2ObjectKey("2chat/statuses/" + String(userId), "status." + extension);
    return uploadBufferToB2(buffer, validation.mimeType, key);
}

const isValidStatusId = id => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);

// ================= CREATE STATUS =================
exports.createStatus = async (req, res) => {

    try {

        const { media, mediaType, text, background } = req.body;
        const username = String(req.user?.username || "").trim();
        const avatar = String(req.user?.avatar || "");

        if (!username || !["image", "video", "text"].includes(mediaType) ||
            (mediaType === "text" && (!String(text || "").trim() || String(text).length > 500))) {
            return res.status(400).json({
                success: false,
                message: "A valid username and status content are required."
            });
        }

        let mediaValidation = null;
        if (mediaType !== "text") {
            mediaValidation = validateStatusMedia(media, mediaType);
            if (!mediaValidation.valid) {
                return res.status(400).json({ success: false, message: mediaValidation.error });
            }
        }

        // Keep the limit per account within the active 24-hour status window.
        const activeCount = await Status.countDocuments({
            username,
            expiresAt: { $gt: new Date() }
        });

        if (activeCount >= 20) {
            return res.status(429).json({
                success: false,
                message: "You have reached the limit of 20 active statuses. Try again when an older status expires."
            });
        }

        let storedMedia = "";
        if (mediaType !== "text") {
            storedMedia = await storeStatusMedia(media, mediaValidation, req.user._id);
        }

        let status;
        try {
            status = await Status.create({
                username,
                avatar,
                media: storedMedia,
                mediaType,
                text,
                background
            });
        } catch (saveError) {
            if (storedMedia.startsWith("b2://")) {
                const { deleteVideoFromB2 } = require("../config/backblaze");
                await deleteVideoFromB2(storedMedia.slice(5)).catch(cleanupError => {
                    console.error("STATUS B2 ORPHAN CLEANUP ERROR:", cleanupError.message);
                });
            }
            throw saveError;
        }

        res.json({
            success: true,
            status
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};


// ================= GET ALL STATUS =================
exports.getStatuses = async (req, res) => {

    try {

        const statuses = await Status.find({ expiresAt: { $gt: new Date() } })
            .sort({ createdAt: -1 });

        const usernames = [...new Set(statuses.map(status => String(status.username || "").trim()).filter(Boolean))];
        const statusUsers = usernames.length
            ? await User.find({ username: { $in: usernames } })
                .select("username createdAt verifiedBadgeStatus verifiedBadgeExpiresAt")
                .lean()
            : [];

        const usersByName = new Map(statusUsers.map(item => [String(item.username).toLowerCase(), item]));
        const legacyCutoffRaw = process.env.VERIFIED_BADGE_LEGACY_CUTOFF_AT;
        const legacyCutoff = legacyCutoffRaw ? new Date(legacyCutoffRaw) : null;
        const hasValidLegacyCutoff = Boolean(legacyCutoff && !Number.isNaN(legacyCutoff.getTime()));
        const now = new Date();

        const publicStatuses = statuses.map(status => {
            const item = status.toObject();
            const owner = usersByName.get(String(status.username || "").toLowerCase());
            const isLegacyEligible = Boolean(
                owner && hasValidLegacyCutoff && owner.createdAt && owner.createdAt < legacyCutoff
            );
            const hasActivePaidBadge = Boolean(
                owner && owner.verifiedBadgeExpiresAt && owner.verifiedBadgeExpiresAt > now
            );

            item.verifiedBadgeActive = Boolean(
                owner &&
                owner.verifiedBadgeStatus === "approved" &&
                (isLegacyEligible || hasActivePaidBadge)
            );
            return item;
        });

        res.json({
            success: true,
            statuses: publicStatuses
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};


// ================= GET ONE STATUS =================
exports.getStatusById = async (req, res) => {

    try {

        if (!isValidStatusId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid status ID." });
        }

        const status = await Status.findOne({ _id: req.params.id, expiresAt: { $gt: new Date() } });

        if (!status) {

            return res.json({
                success: false,
                message: "Status not found"
            });

        }

        res.json({
            success: true,
            status
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};


// ================= VIEW STATUS =================
exports.viewStatus = async (req, res) => {

    try {

        const { id } = req.params;
        const username = String(req.user?.username || "").trim();

        if (!isValidStatusId(id)) {
            return res.status(400).json({ success: false, message: "Invalid status ID." });
        }

        if (!username) return res.status(401).json({ success: false, message: "Authentication required." });

        // Never count a view against an expired status, even if the client retained its ID.
        const statusFilter = { _id: id, expiresAt: { $gt: new Date() } };
        const status = await Status.findOne(statusFilter);

        if (!status) {
            return res.json({ success: false, message: "Status not found" });
        }

        // Use a conditional atomic update: concurrent requests from the same
        // viewer cannot both append a view record.
        await Status.updateOne(
            { ...statusFilter, "views.username": { $ne: username } },
            { $push: { views: { username, viewedAt: new Date() } } }
        );

        // Read the current count after the atomic write rather than returning
        // the stale document loaded before the update.
        const latest = await Status.findOne(statusFilter).select("views").lean();

        res.json({
            success: true,
            views: Array.isArray(latest?.views) ? latest.views.length : 0
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};
