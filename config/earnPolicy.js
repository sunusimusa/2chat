// Central 2Chat Earn pilot policy.
// Points are promotional in-app units only. They are not cash, crypto,
// transferable value, Wallet coins, or a promise of withdrawal/conversion.
module.exports = Object.freeze({
  points: Object.freeze({
    dailyCheckIn: 10,
    rewardedAd: 25,
    qualifiedReferral: 300,
    communityTask: 50
  }),
  limits: Object.freeze({
    rewardedAdsPerDay: 5,
    rewardedAdPointsPerDay: 125,
    dailyCheckInPerDay: 1,
    communityPostPerDay: 1,
    communityShortPerDay: 1
  }),
  ads: Object.freeze({
    provider: "admob",
    format: "rewarded",
    requireExplicitOptIn: true,
    requireServerSideVerification: true,
    enabled: false
  }),
  referrals: Object.freeze({
    statusOnSignup: "pending",
    minimumAccountAgeDays: 7,
    requireVerifiedEmail: true,
    requireDistinctInvitee: true,
    requireManualOrAutomatedFraudReview: true,
    rewardsEnabled: false
  }),
  communityTasks: Object.freeze({
    approvalMode: "automatic_moderation",
    requireApprovedPostOrShort: true,
    rewardsEnabled: true
  }),
  coinConversion: Object.freeze({
    enabled: false,
    rate: null,
    destination: "2Chat Coin",
    reason: "Conversion requires a funded and audited conversion policy and must remain separate from the existing Wallet coin balance until activated."
  }),
  redemption: Object.freeze({
    enabled: false,
    cashConversionRate: null,
    reason: "Cash conversion must be funded and approved before activation."
  })
});
