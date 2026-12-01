const mongoose = require("mongoose");
const DataRewardWallet = require("../models/DataRewardWallet");
const Post = require("../models/Post");
const ShortVideo = require("../models/ShortVideo");

const REWARDS = {
    post: { target: 3, amountMB: 15 },
    shorts: { target: 2, amountMB: 70 },
    share: { target: 3, amountMB: 15 },
    weekly: { target: 7, amountMB: 300 }
};

function nigeriaDateKey(date = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(date);
}

function dateStart(dateKey) {
    return new Date(dateKey + "T00:00:00+01:00");
}

function nextDateKey(dateKey, offset) {
    const date = new Date(dateKey + "T12:00:00+01:00");
    date.setDate(date.getDate() + offset);
    return nigeriaDateKey(date);
}

async function getOrCreateWallet(userId) {
    let wallet = await DataRewardWallet.findOne({ userId });
    if (!wallet) {
        try {
            wallet = await DataRewardWallet.create({ userId });
        } catch (error) {
            if (error.code !== 11000) throw error;
            wallet = await DataRewardWallet.findOne({ userId });
        }
    }
    return wallet;
}

async function getDailyProgress(userId, dateKey) {
    const start = dateStart(dateKey);
    const end = dateStart(nextDateKey(dateKey, 1));

    const [posts, shorts] = await Promise.all([
        Post.countDocuments({
            userId,
            createdAt: { $gte: start, $lt: end },
            isRemoved: { $ne: true },
            moderationStatus: { $nin: ["rejected", "removed"] }
        }),
        ShortVideo.countDocuments({
            userId,
            createdAt: { $gte: start, $lt: end },
            moderationStatus: "approved"
        })
    ]);

    return { posts, shorts };
}

function getRecord(wallet, dateKey) {
    return wallet.dailyRecords.find(record => record.dateKey === dateKey);
}

async function buildStatus(user, wallet) {
    const dateKey = nigeriaDateKey();
    const progress = await getDailyProgress(user._id, dateKey);
    const record = getRecord(wallet, dateKey);
    const shares = wallet.shareEvents.filter(event => event.dateKey === dateKey).length;

    const boxes = {
        post: {
            target: REWARDS.post.target,
            progress: Math.min(progress.posts, REWARDS.post.target),
            amountMB: REWARDS.post.amountMB,
            claimed: !!record?.postClaimed,
            complete: progress.posts >= REWARDS.post.target
        },
        shorts: {
            target: REWARDS.shorts.target,
            progress: Math.min(progress.shorts, REWARDS.shorts.target),
            amountMB: REWARDS.shorts.amountMB,
            claimed: !!record?.shortsClaimed,
            complete: progress.shorts >= REWARDS.shorts.target
        },
        share: {
            target: REWARDS.share.target,
            progress: Math.min(shares, REWARDS.share.target),
            amountMB: REWARDS.share.amountMB,
            claimed: !!record?.shareClaimed,
            complete: shares >= REWARDS.share.target
        }
    };

    const completedToday = Object.values(boxes).every(box => box.complete);
    let streakDays = 0;
    for (let i = 0; i < 7; i++) {
        const key = nextDateKey(dateKey, -i);
        const daily = getRecord(wallet, key);
        if (!daily || !daily.postClaimed || !daily.shortsClaimed || !daily.shareClaimed) break;
        streakDays++;
    }

    const weeklyAvailable = streakDays >= 7 &&
        !wallet.dailyRecords.some(item => item.weeklyBonusCredited &&
            item.dateKey >= nextDateKey(dateKey, -6) && item.dateKey <= dateKey);

    return {
        date: dateKey,
        boxes,
        dailyEarnedMB: Object.values(boxes).reduce((sum, box) => sum + (box.claimed ? box.amountMB : 0), 0),
        dailyMaximumMB: 100,
        balanceMB: wallet.balanceMB,
        lifetimeEarnedMB: wallet.lifetimeEarnedMB,
        streakDays,
        weeklyBonusMB: REWARDS.weekly.amountMB,
        weeklyAvailable,
        completedToday,
        canClaim1GB: wallet.balanceMB >= 1000,
        claims: wallet.claims.slice(-10).reverse()
    };
}

exports.getRewardsStatus = async (req, res) => {
    try {
        const wallet = await getOrCreateWallet(req.user._id);
        return res.json({ success: true, rewards: await buildStatus(req.user, wallet) });
    } catch (error) {
        console.error("DATA REWARDS STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to load Data Rewards." });
    }
};

exports.recordPostShare = async (req, res) => {
    try {
        const { postId } = req.body;
        if (!mongoose.isValidObjectId(postId)) {
            return res.status(400).json({ success: false, message: "Valid post ID is required." });
        }
        const post = await Post.findById(postId).select("_id isRemoved moderationStatus");
        if (!post || post.isRemoved || ["rejected", "removed"].includes(post.moderationStatus)) {
            return res.status(404).json({ success: false, message: "Post not available." });
        }

        const wallet = await getOrCreateWallet(req.user._id);
        const dateKey = nigeriaDateKey();
        const alreadyShared = wallet.shareEvents.some(event =>
            event.dateKey === dateKey && String(event.contentId) === String(postId)
        );
        if (!alreadyShared && wallet.shareEvents.filter(event => event.dateKey === dateKey).length < 20) {
            wallet.shareEvents.push({ contentType: "post", contentId: postId, dateKey });
            await wallet.save();
        }
        return res.json({ success: true, recorded: !alreadyShared });
    } catch (error) {
        console.error("DATA REWARDS SHARE ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to record share." });
    }
};

exports.claimDailyBox = async (req, res) => {
    try {
        const { box } = req.body;
        if (!["post", "shorts", "share"].includes(box)) {
            return res.status(400).json({ success: false, message: "Invalid reward box." });
        }

        const wallet = await getOrCreateWallet(req.user._id);
        const dateKey = nigeriaDateKey();
        const progress = await getDailyProgress(req.user._id, dateKey);
        const shareCount = wallet.shareEvents.filter(event => event.dateKey === dateKey).length;
        const record = getRecord(wallet, dateKey) || { dateKey };

        const checks = {
            post: progress.posts >= REWARDS.post.target,
            shorts: progress.shorts >= REWARDS.shorts.target,
            share: shareCount >= REWARDS.share.target
        };
        const claimedKey = box + "Claimed";

        if (record[claimedKey]) {
            return res.status(409).json({ success: false, message: "You have already claimed this box today." });
        }
        if (!checks[box]) {
            return res.status(400).json({ success: false, message: "Complete the required activities first." });
        }

        record[claimedKey] = true;
        const existing = getRecord(wallet, dateKey);
        if (existing) {
            existing[claimedKey] = true;
        } else {
            wallet.dailyRecords.push(record);
        }

        const current = getRecord(wallet, dateKey);
        if (current.postClaimed && current.shortsClaimed && current.shareClaimed) {
            current.dailyCompletedAt = new Date();
        }

        const amountMB = REWARDS[box].amountMB;
        wallet.balanceMB += amountMB;
        wallet.lifetimeEarnedMB += amountMB;
        await wallet.save();

        return res.json({ success: true, message: "Reward added to your 2Chat Data Wallet.", amountMB, rewards: await buildStatus(req.user, wallet) });
    } catch (error) {
        console.error("DATA REWARD BOX CLAIM ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to claim this reward." });
    }
};

exports.claimWeeklyBonus = async (req, res) => {
    try {
        const wallet = await getOrCreateWallet(req.user._id);
        const today = nigeriaDateKey();
        const keys = Array.from({ length: 7 }, (_, index) => nextDateKey(today, -6 + index));
        const complete = keys.every(key => {
            const record = getRecord(wallet, key);
            return record && record.postClaimed && record.shortsClaimed && record.shareClaimed;
        });

        if (!complete) {
            return res.status(400).json({ success: false, message: "Complete all daily reward boxes for seven consecutive days first." });
        }
        const finalDay = getRecord(wallet, today);
        if (finalDay.weeklyBonusCredited) {
            return res.status(409).json({ success: false, message: "This week's bonus has already been claimed." });
        }

        finalDay.weeklyBonusCredited = true;
        wallet.balanceMB += REWARDS.weekly.amountMB;
        wallet.lifetimeEarnedMB += REWARDS.weekly.amountMB;
        await wallet.save();

        return res.json({ success: true, amountMB: REWARDS.weekly.amountMB, message: "Weekly streak bonus added.", rewards: await buildStatus(req.user, wallet) });
    } catch (error) {
        console.error("WEEKLY DATA BONUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to claim weekly bonus." });
    }
};

exports.claimOneGB = async (req, res) => {
    try {
        const wallet = await getOrCreateWallet(req.user._id);
        if (wallet.balanceMB < 1000) {
            return res.status(400).json({ success: false, message: "You need at least 1,000MB before claiming data." });
        }

        const pending = wallet.claims.find(claim =>
            ["pending_api", "processing"].includes(claim.status)
        );
        if (pending) {
            return res.status(409).json({ success: false, message: "Your 1GB claim is already waiting for data service connection." });
        }

        // API is intentionally not connected yet. Reserve the balance and queue
        // the request; the later reseller integration will deliver the bundle.
        wallet.balanceMB -= 1000;
        wallet.claims.push({
            type: "data_1gb",
            amountMB: 1000,
            status: "pending_api"
        });
        await wallet.save();

        return res.status(202).json({
            success: true,
            message: "Your 1GB claim is saved. Data delivery will activate after the reseller API is connected.",
            deliveryStatus: "pending_api",
            rewards: await buildStatus(req.user, wallet)
        });
    } catch (error) {
        console.error("1GB DATA CLAIM ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to submit your 1GB claim." });
    }
};
