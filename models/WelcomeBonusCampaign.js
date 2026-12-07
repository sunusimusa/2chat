const mongoose = require("mongoose");

const campaignSchema = new mongoose.Schema({
    _id: { type: String, default: "launch-promotion" },
    claimedCount: { type: Number, default: 0, min: 0, max: 50 }
}, { timestamps: true });

module.exports = mongoose.model("WelcomeBonusCampaign", campaignSchema);
