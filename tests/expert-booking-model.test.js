"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ExpertBooking = require("../models/ExpertBooking");

test("ExpertBooking records the supported service and session modes", () => {
  assert.deepEqual(ExpertBooking.schema.path("serviceMode").enumValues, ["free", "paid"]);
  assert.deepEqual(ExpertBooking.schema.path("sessionMode").enumValues, ["chat", "voice", "video"]);
  assert.equal(ExpertBooking.schema.path("payment.reference").options.unique, true);
  assert.equal(ExpertBooking.schema.path("payment.reference").defaultValue, undefined);
  assert.ok(ExpertBooking.schema.indexes().some(([keys, options]) => keys.activeSlotKey === 1 && options.unique === true));
  assert.equal(ExpertBooking.schema.path("durationMinutes").defaultValue, 60);
  assert.ok(ExpertBooking.schema.path("status").enumValues.includes("refund_attention"));
  assert.ok(ExpertBooking.schema.path("status").enumValues.includes("refund_failed"));
});

test("ExpertBooking rejects self-booking", async () => {
  const booking = new ExpertBooking({
    learner: "507f1f77bcf86cd799439011",
    expert: "507f1f77bcf86cd799439011",
    expertProfile: "507f191e810c19729de860ea",
    serviceTitle: "JavaScript mentoring",
    serviceMode: "free",
    sessionMode: "chat",
    scheduledAt: new Date(Date.now() + 86400000),
    amount: 0,
    currency: "NGN"
  });
  const error = await booking.validate().catch(value => value);
  assert.ok(error.errors.expert);
});

test("ExpertBooking enforces zero-priced free and positive-priced paid sessions", async () => {
  const base = {
    learner: "507f1f77bcf86cd799439011",
    expert: "507f191e810c19729de860ea",
    expertProfile: "507f1f77bcf86cd799439012",
    serviceTitle: "JavaScript mentoring",
    sessionMode: "chat",
    scheduledAt: new Date(Date.now() + 86400000),
    currency: "NGN"
  };
  const freeWithPrice = new ExpertBooking({ ...base, serviceMode: "free", amount: 1000 });
  const paidWithoutPrice = new ExpertBooking({ ...base, serviceMode: "paid", amount: 0 });
  const freeError = await freeWithPrice.validate().catch(value => value);
  const paidError = await paidWithoutPrice.validate().catch(value => value);
  assert.ok(freeError.errors.amount);
  assert.ok(paidError.errors.amount);
});
