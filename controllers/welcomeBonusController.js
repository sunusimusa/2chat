const WelcomeCoinBonusClaim = require("../models/WelcomeCoinBonusClaim");
const User = require("../models/User");
const { awardWelcomeCoins, WELCOME_COINS } = require("../services/welcomeCoinBonusService");

exports.getStatus = async (req, res) => {
  try {
    const [claim, user] = await Promise.all([
      WelcomeCoinBonusClaim.findOne({ userId: req.user._id }).lean(),
      User.findById(req.user._id).select("+welcomeBonusEligible").lean()
    ]);
    return res.json({
      success: true,
      awarded: Boolean(claim),
      eligible: Boolean(user && user.welcomeBonusEligible === true && !claim),
      coinsAwarded: claim ? claim.coins : 0,
      bonusCoins: WELCOME_COINS
    });
  } catch (error) {
    console.error("WELCOME COIN BONUS STATUS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to check your welcome bonus." });
  }
};

exports.claim = async (req, res) => {
  try {
    const result = await awardWelcomeCoins(req.user._id);
    return res.status(result.awarded ? 201 : 200).json({
      success: true,
      ...result,
      message: result.awarded
        ? "Welcome! 1,000 2Chat Coins have been added to your Wallet."
        : result.alreadyAwarded
          ? "Your welcome bonus has already been credited."
          : "This welcome bonus is available only to newly registered accounts."
    });
  } catch (error) {
    console.error("WELCOME COIN BONUS CLAIM ERROR:", error);
    return res.status(503).json({
      success: false,
      message: "Your welcome coins could not be credited right now. Please try again."
    });
  }
};
