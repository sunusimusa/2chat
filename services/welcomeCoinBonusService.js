const mongoose = require("mongoose");
const Wallet = require("../models/Wallet");
const User = require("../models/User");
const WelcomeCoinBonusClaim = require("../models/WelcomeCoinBonusClaim");

const WELCOME_COINS = 1000;

async function awardWelcomeCoins(userId) {
  if (!userId) throw new Error("User ID is required for welcome bonus.");

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const user = await User.findById(userId).select("+welcomeBonusEligible").session(session);
      if (!user) throw new Error("User account was not found.");

      const existing = await WelcomeCoinBonusClaim.findOne({ userId }).session(session).lean();
      if (existing) {
        const wallet = await Wallet.findOne({ userId }).session(session).lean();
        result = { awarded: false, alreadyAwarded: true, eligible: false, coinsAwarded: existing.coins, walletCoins: Number(wallet?.coins || 0) };
        return;
      }

      if (user.welcomeBonusEligible !== true) {
        result = { awarded: false, alreadyAwarded: false, eligible: false, coinsAwarded: 0, walletCoins: 0 };
        return;
      }

      await WelcomeCoinBonusClaim.create([{ userId, coins: WELCOME_COINS, type: "new_user_welcome" }], { session });

      const wallet = await Wallet.findOneAndUpdate(
        { userId },
        {
          $inc: { coins: WELCOME_COINS },
          $setOnInsert: {
            userId, totalPurchased: 0, totalSpent: 0, totalEarned: 0,
            platformCommission: 0, availableBalance: 0, withdrawalLockedBalance: 0,
            totalWithdrawn: 0, giftsSent: 0, giftsReceived: 0
          }
        },
        { new: true, upsert: true, session, setDefaultsOnInsert: true }
      );

      user.welcomeBonusEligible = false;
      await user.save({ session });

      result = { awarded: true, alreadyAwarded: false, eligible: true, coinsAwarded: WELCOME_COINS, walletCoins: Number(wallet.coins || 0) };
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { awardWelcomeCoins, WELCOME_COINS };
