// Central 2Chat Earn pilot policy.
// Points are promotional in-app units only. They are not cash, crypto,
// transferable value, or a promise of withdrawal.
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
    dailyCheckInPerDay: 1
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
    requireManualOrAutomatedFraudReview: true
  }),
  redemption: Object.freeze({
    enabled: false,
    cashConversionRate: null,
    reason: "Cash conversion must be funded and approved before activation."
  })
});
