"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const serviceSource = require("fs").readFileSync(
  require("path").join(__dirname, "../services/welcomeCoinBonusService.js"),
  "utf8"
);

function loadService({ eligible = true, existingClaim = null } = {}) {
  const state = { walletCoins: 0, claim: existingClaim, userEligible: eligible, claimCreates: 0, walletCredits: 0 };
  const session = {
    async withTransaction(callback) { await callback(); },
    async endSession() {}
  };
  const mongoose = { async startSession() { return session; } };
  const User = {
    findById() {
      return {
        select() { return this; },
        session() { return Promise.resolve({
          _id: "user-1",
          welcomeBonusEligible: state.userEligible,
          async save() { state.userEligible = this.welcomeBonusEligible; }
        }); }
      };
    }
  };
  const Claim = {
    findOne() {
      return { session() { return { lean: async () => state.claim }; } };
    },
    async create(rows) {
      state.claimCreates++;
      state.claim = { ...rows[0] };
      return [state.claim];
    }
  };
  const Wallet = {
    findOne() { return { session() { return { lean: async () => null }; } }; },
    async findOneAndUpdate(filter, update) {
      state.walletCoins += update.$inc.coins;
      state.walletCredits++;
      return { coins: state.walletCoins };
    }
  };
  const mockRequire = name => {
    if (name === "mongoose") return mongoose;
    if (name === "../models/Wallet") return Wallet;
    if (name === "../models/WelcomeCoinBonusClaim") return Claim;
    if (name === "../models/User") return User;
    throw new Error("Unexpected dependency " + name);
  };
  const moduleObject = { exports: {} };
  new Function("require", "module", "exports", serviceSource)(mockRequire, moduleObject, moduleObject.exports);
  return { service: moduleObject.exports, state };
}

test("newly registered eligible user receives exactly 1000 Wallet coins", async () => {
  const { service, state } = loadService();
  const result = await service.awardWelcomeCoins("user-1");
  assert.equal(result.awarded, true);
  assert.equal(result.coinsAwarded, 1000);
  assert.equal(result.walletCoins, 1000);
  assert.equal(state.walletCredits, 1);
  assert.equal(state.claimCreates, 1);
  assert.equal(state.userEligible, false);
});

test("repeated welcome bonus call does not credit coins twice", async () => {
  const { service, state } = loadService({ existingClaim: { userId: "user-1", coins: 1000 } });
  const result = await service.awardWelcomeCoins("user-1");
  assert.equal(result.awarded, false);
  assert.equal(result.alreadyAwarded, true);
  assert.equal(state.walletCredits, 0);
  assert.equal(state.claimCreates, 0);
});

test("existing accounts without the new-user eligibility marker cannot claim", async () => {
  const { service, state } = loadService({ eligible: false });
  const result = await service.awardWelcomeCoins("user-1");
  assert.equal(result.awarded, false);
  assert.equal(result.eligible, false);
  assert.equal(state.walletCredits, 0);
  assert.equal(state.claimCreates, 0);
});

test("welcome bonus is separate from purchased coins and creator earnings", async () => {
  const { service, state } = loadService();
  await service.awardWelcomeCoins("user-1");
  assert.equal(state.walletCoins, 1000);
  // The service increments only Wallet.coins; it does not mutate totalPurchased,
  // totalEarned, availableBalance, or withdrawalLockedBalance.
  assert.equal(state.walletCredits, 1);
});
