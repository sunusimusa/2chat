"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../controllers/referralController.js"),
  "utf8"
);

const INVITER = "aaaaaaaaaaaaaaaaaaaaaaaa";
const INVITEE = "bbbbbbbbbbbbbbbbbbbbbbbb";

function makeHarness(options = {}) {
  const writes = [];
  const invitees = options.invitees || [{
    _id: INVITEE,
    createdAt: new Date("2026-12-01T10:00:00.000Z")
  }];
  const recent = options.recent || [{
    inviteeId: { username: "newmember", avatar: "/avatar.png" },
    status: "pending",
    createdAt: new Date("2026-12-01T10:00:00.000Z")
  }];

  const User = {
    find(filter) {
      assert.deepEqual(filter, { referredBy: INVITER });
      return {
        select(fields) {
          assert.equal(fields, "_id createdAt");
          return { lean: async () => invitees };
        }
      };
    },
    findOneAndUpdate() {
      throw new Error("Existing referral code should not be regenerated in this test.");
    }
  };

  const Referral = {
    async updateOne(filter, update, opts) {
      writes.push({ filter, update, opts });
    },
    async countDocuments(filter) {
      if (!filter.status) return 1;
      return filter.status === "pending" ? 1 : 0;
    },
    find(filter) {
      assert.deepEqual(filter, { inviterId: INVITER });
      return {
        sort(spec) {
          assert.deepEqual(spec, { createdAt: -1 });
          return this;
        },
        limit(value) {
          assert.equal(value, 20);
          return this;
        },
        populate(pathName, fields) {
          assert.equal(pathName, "inviteeId");
          assert.equal(fields, "username avatar");
          return this;
        },
        lean: async () => recent
      };
    }
  };

  const mockRequire = name => {
    if (name === "crypto") return require("node:crypto");
    if (name === "../models/User") return User;
    if (name === "../models/Referral") return Referral;
    throw new Error("Unexpected dependency: " + name);
  };

  const moduleObject = { exports: {} };
  new Function("require", "module", "exports", source)(
    mockRequire,
    moduleObject,
    moduleObject.exports
  );

  return { controller: moduleObject.exports, writes };
}

function response() {
  return {
    statusCode: 200,
    data: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return this; }
  };
}

test("repairs a missing referral row from immutable User.referredBy attribution", async () => {
  const { controller, writes } = makeHarness();
  const res = response();

  await controller.getMyReferrals({
    user: { _id: INVITER, referralCode: "A1B2C3D4" },
    protocol: "https",
    get: () => "2chat.example"
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].filter, { inviteeId: INVITEE });
  assert.equal(writes[0].update.$setOnInsert.inviterId, INVITER);
  assert.equal(writes[0].update.$setOnInsert.inviteeId, INVITEE);
  assert.equal(writes[0].update.$setOnInsert.referralCode, "A1B2C3D4");
  assert.equal(writes[0].update.$setOnInsert.status, "pending");
  assert.equal(writes[0].opts.upsert, true);
});

test("returns a referral link, summary counts and safe recent-invite fields", async () => {
  const { controller } = makeHarness();
  const res = response();

  await controller.getMyReferrals({
    user: { _id: INVITER, referralCode: "A1B2C3D4" },
    protocol: "https",
    get: () => "2chat.example"
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.data.success, true);
  assert.equal(res.data.referral.link, "https://2chat.example/register.html?ref=A1B2C3D4");
  assert.equal(res.data.referral.total, 1);
  assert.equal(res.data.referral.pending, 1);
  assert.equal(res.data.referral.qualified, 0);
  assert.equal(res.data.referral.rewardStatus, "inactive");
  assert.deepEqual(res.data.referral.referrals[0], {
    username: "newmember",
    avatar: "/avatar.png",
    status: "pending",
    joinedAt: new Date("2026-12-01T10:00:00.000Z")
  });
});

test("returns an empty recent-invite list when the inviter has no invitees", async () => {
  const { controller, writes } = makeHarness({ invitees: [], recent: [] });
  const res = response();

  await controller.getMyReferrals({
    user: { _id: INVITER, referralCode: "A1B2C3D4" },
    protocol: "https",
    get: () => "2chat.example"
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(writes.length, 0);
  assert.deepEqual(res.data.referral.referrals, []);
  assert.equal(res.data.referral.total, 1); // mocked aggregate count
});

test("fails closed with a generic response when referral storage fails", async () => {
  const { controller } = makeHarness();
  const res = response();
  const originalError = console.error;
  console.error = () => {};
  try {
    const failingController = controller;
    // Simulate a missing authenticated user, which causes the code lookup to fail safely.
    await failingController.getMyReferrals({
      user: null,
      protocol: "https",
      get: () => "2chat.example"
    }, res);
  } finally {
    console.error = originalError;
  }
  assert.equal(res.statusCode, 500);
  assert.equal(res.data.success, false);
  assert.equal(res.data.message, "Unable to load referral details.");
});
