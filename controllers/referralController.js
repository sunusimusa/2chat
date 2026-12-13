const crypto = require("crypto");
const User = require("../models/User");
const Referral = require("../models/Referral");

async function ensureReferralCode(user) {
  if (user.referralCode) return user.referralCode;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    try {
      const updated = await User.findOneAndUpdate(
        { _id: user._id, $or: [{ referralCode: null }, { referralCode: { $exists: false } }] },
        { $set: { referralCode: code } },
        { new: true }
      ).select("referralCode");
      if (updated?.referralCode) return updated.referralCode;
      const current = await User.findById(user._id).select("referralCode");
      if (current?.referralCode) return current.referralCode;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  throw new Error("Unable to create a referral code.");
}

exports.getMyReferrals = async (req, res) => {
  try {
    const code = await ensureReferralCode(req.user);
    const [total, pending, qualified, referrals] = await Promise.all([
      Referral.countDocuments({ inviterId: req.user._id }),
      Referral.countDocuments({ inviterId: req.user._id, status: "pending" }),
      Referral.countDocuments({ inviterId: req.user._id, status: "qualified" }),
      Referral.find({ inviterId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .populate("inviteeId", "username avatar")
        .lean()
    ]);

    const base = process.env.PUBLIC_APP_URL || (req.protocol + "://" + req.get("host"));
    return res.json({
      success: true,
      referral: {
        code,
        link: base.replace(/\/$/, "") + "/register.html?ref=" + encodeURIComponent(code),
        total,
        pending,
        qualified,
        rewardStatus: "inactive",
        referrals: referrals.map(item => ({
          username: item.inviteeId?.username || "2Chat user",
          avatar: item.inviteeId?.avatar || "/images/default.png",
          status: item.status,
          joinedAt: item.createdAt
        }))
      }
    });
  } catch (error) {
    console.error("GET REFERRALS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load referral details." });
  }
};
