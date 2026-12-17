"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ExpertBooking = require("../models/ExpertBooking");
const ExpertProfile = require("../models/ExpertProfile");
const User = require("../models/User");
const controller = require("../controllers/expertBookingController");

function futureHour() { const value = new Date(); value.setHours(value.getHours() + 2, 0, 0, 0); return value.toISOString(); }
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
async function stub(target, name, implementation, run) {
  const original = target[name]; target[name] = implementation;
  try { await run(); } finally { if (original === undefined) delete target[name]; else target[name] = original; }
}

test("booking rejects invalid session format before database writes", async () => {
  let read = false;
  await stub(ExpertProfile, "findOne", () => { read = true; }, async () => {
    const res = response();
    await controller.createBooking({ user: { _id: "507f1f77bcf86cd799439011" }, body: {
      expertProfileId: "507f1f77bcf86cd799439012", scheduledAt: new Date(Date.now() + 3600000).toISOString(), sessionMode: "in-person"
    } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(read, false);
  });
});

test("paid booking uses the expert's server-side price and not the client amount", async () => {
  const expertId = "507f191e810c19729de860ea";
  const learnerId = "507f1f77bcf86cd799439011";
  const profileId = "507f1f77bcf86cd799439012";
  const profile = { _id: profileId, user: expertId, title: "JavaScript Mentor", serviceMode: "paid",
    verificationStatus: "verified", priceCurrency: "NGN", priceAmount: 7500 };
  let created;
  await stub(ExpertProfile, "findOne", async () => profile, async () => {
    await stub(User, "findOne", () => ({ select: async () => ({ _id: expertId, blockedUsers: [] }) }), async () => {
      await stub(ExpertBooking, "findOne", () => ({ select: async () => null }), async () => {
        await stub(ExpertBooking, "create", async value => { created = value; return { _id: "booking-1", ...value, createdAt: new Date(), updatedAt: new Date() }; }, async () => {
          const res = response();
          await controller.createBooking({ user: { _id: learnerId, blockedUsers: [] }, body: {
            expertProfileId: profileId, scheduledAt: futureHour(),
            sessionMode: "chat", serviceMode: "free", amount: 1, priceAmount: 1
          } }, res);
          assert.equal(res.statusCode, 201);
          assert.equal(created.amount, 7500);
          assert.equal(created.serviceMode, "paid");
          assert.equal(created.currency, "NGN");
          assert.equal(created.durationMinutes, 60);
          assert.equal(created.activeSlotKey, expertId + ":" + created.scheduledAt.toISOString());
        });
      });
    });
  });
});

test("unverified expert cannot receive paid booking requests", async () => {
  const profile = { _id: "507f1f77bcf86cd799439012", user: "507f191e810c19729de860ea",
    title: "Mentor", serviceMode: "paid", verificationStatus: "pending", priceCurrency: "NGN", priceAmount: 5000 };
  await stub(ExpertProfile, "findOne", async () => profile, async () => {
    const res = response();
    await controller.createBooking({ user: { _id: "507f1f77bcf86cd799439011", blockedUsers: [] }, body: {
      expertProfileId: profile._id, scheduledAt: new Date(Date.now() + 2 * 3600000).toISOString(), sessionMode: "chat"
    } }, res);
    assert.equal(res.statusCode, 403);
  });
});
