const WelcomeBonusCampaign = require("../models/WelcomeBonusCampaign");
const WelcomeBonusClaim = require("../models/WelcomeBonusClaim");

const CAPACITY = 50;
const AMOUNT_MB = 500;
const ACTIVE = process.env.WELCOME_BONUS_ACTIVE === "true";
const START_AT = process.env.WELCOME_BONUS_START_AT ? new Date(process.env.WELCOME_BONUS_START_AT) : null;

async function getCampaign() {
    let campaign = await WelcomeBonusCampaign.findById("launch-promotion");
    if (!campaign) {
        try {
            campaign = await WelcomeBonusCampaign.create({ _id: "launch-promotion", claimedCount: 0 });
        } catch (error) {
            if (error.code !== 11000) throw error;
            campaign = await WelcomeBonusCampaign.findById("launch-promotion");
        }
    }
    return campaign;
}

exports.getStatus = async (req, res) => {
    try {
        const existing = await WelcomeBonusClaim.findOne({ userId: req.user._id }).lean();
        if (existing) {
            return res.json({ success: true, mode: "claimed", claimStatus: existing.status });
        }

        if (!ACTIVE || !START_AT || Number.isNaN(START_AT.getTime())) {
            return res.json({ success: true, mode: "home", reason: "promotion_inactive" });
        }
        if (req.user.createdAt && new Date(req.user.createdAt) < START_AT) {
            return res.json({ success: true, mode: "home", reason: "registered_before_campaign" });
        }

        const campaign = await getCampaign();
        return res.json({
            success: true,
            mode: campaign.claimedCount < CAPACITY ? "promotion" : "rewards",
            claimedCount: campaign.claimedCount,
            capacity: CAPACITY,
            amountMB: AMOUNT_MB
        });
    } catch (error) {
        console.error("WELCOME BONUS STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to check the welcome promotion." });
    }
};

exports.claim = async (req, res) => {
    let reserved = false;
    try {
        if (!ACTIVE || !START_AT || Number.isNaN(START_AT.getTime()) ||
            (req.user.createdAt && new Date(req.user.createdAt) < START_AT)) {
            return res.status(403).json({ success: false, message: "You are not eligible for this launch promotion." });
        }

        const network = String(req.body.network || "");
        if (!["MTN", "Airtel", "Glo", "9mobile"].includes(network)) {
            return res.status(400).json({ success: false, message: "Please select your mobile network." });
        }
        if (!req.user.phoneNumber) {
            return res.status(400).json({ success: false, message: "Your registered phone number is missing." });
        }

        const existing = await WelcomeBonusClaim.findOne({ userId: req.user._id }).lean();
        if (existing) {
            return res.status(409).json({ success: false, alreadyClaimed: true, message: "You have already submitted your launch bonus claim." });
        }

        await getCampaign();
        const slot = await WelcomeBonusCampaign.findOneAndUpdate(
            { _id: "launch-promotion", claimedCount: { $lt: CAPACITY } },
            { $inc: { claimedCount: 1 } },
            { new: true }
        );

        if (!slot) {
            return res.status(409).json({ success: false, campaignFull: true, message: "The first 50 launch bonuses have been claimed." });
        }
        reserved = true;

        const saved = await WelcomeBonusClaim.create({
            userId: req.user._id,
            phoneNumber: req.user.phoneNumber,
            network,
            amountMB: AMOUNT_MB,
            status: "pending_api"
        });

        return res.status(202).json({
            success: true,
            message: "Your 500MB launch bonus claim has been saved. Data delivery is pending until the reseller service is connected.",
            deliveryStatus: saved.status
        });
    } catch (error) {
        if (reserved) {
            await WelcomeBonusCampaign.updateOne(
                { _id: "launch-promotion", claimedCount: { $gt: 0 } },
                { $inc: { claimedCount: -1 } }
            ).catch(() => {});
        }
        if (error.code === 11000) {
            return res.status(409).json({ success: false, alreadyClaimed: true, message: "You have already submitted your launch bonus claim." });
        }
        console.error("WELCOME BONUS CLAIM ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to save your claim. Please try again." });
    }
};
