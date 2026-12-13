const DataRewardWallet = require("../models/DataRewardWallet");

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

function buildStatus(wallet) {
    return {
        balanceMB: wallet.balanceMB,
        lifetimeEarnedMB: wallet.lifetimeEarnedMB,
        canClaim1GB: wallet.balanceMB >= 1000,
        claims: wallet.claims.slice(-10).reverse()
    };
}

exports.getRewardsStatus = async (req, res) => {
    try {
        const wallet = await getOrCreateWallet(req.user._id);
        return res.json({ success: true, rewards: buildStatus(wallet) });
    } catch (error) {
        console.error("DATA WALLET STATUS ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to load your Data Wallet." });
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

        // Keep the existing queued-claim behavior until the reseller API is integrated.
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
            rewards: buildStatus(wallet)
        });
    } catch (error) {
        console.error("1GB DATA CLAIM ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to submit your 1GB data claim." });
    }
};
