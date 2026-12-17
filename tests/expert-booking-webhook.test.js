"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const CoinPurchase = require("../models/CoinPurchase");
const ExpertBooking = require("../models/ExpertBooking");
const controller = require("../controllers/paystackWebhookController");

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
async function stub(target, name, implementation, run) {
  const original = target[name]; target[name] = implementation;
  try { await run(); } finally { if (original === undefined) delete target[name]; else target[name] = original; }
}
async function signedRequest(payload, secret = "test-webhook-secret") {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const signature = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  return { headers: { "x-paystack-signature": signature }, rawBody, body: payload };
}

test("Expert booking webhook confirms only the exact verified amount, currency and reference", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-1", amount: 5000, currency: "NGN", status: "payment_pending",
    payment: { reference: "2CHAT-BOOK-TEST", verifiedAt: null } };
  let updateCalled = false;
  try {
    await stub(CoinPurchase, "findOne", async () => null, async () => {
      await stub(ExpertBooking, "findOne", async () => booking, async () => {
        await stub(global, "fetch", async () => ({
          ok: true, status: 200,
          json: async () => ({ status: true, data: {
            id: 123, status: "success", amount: 500000, currency: "NGN",
            reference: "2CHAT-BOOK-TEST", paid_at: "2026-12-17T08:00:00.000Z"
          } })
        }), async () => {
          await stub(ExpertBooking, "findOneAndUpdate", async (filter, update) => {
            updateCalled = true;
            assert.equal(filter.status, "payment_pending");
            assert.equal(update.$set.status, "confirmed");
            assert.equal(update.$set["payment.transactionId"], "123");
            return { _id: "booking-1" };
          }, async () => {
            const req = await signedRequest({ event: "charge.success", data: { reference: "2CHAT-BOOK-TEST" } });
            const res = response();
            await controller.paystackWebhook(req, res);
            assert.equal(res.statusCode, 200);
            assert.equal(updateCalled, true);
          });
        });
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});

test("Expert booking webhook rejects a mismatched amount without confirming the booking", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-2", amount: 5000, currency: "NGN", status: "payment_pending",
    payment: { reference: "2CHAT-BOOK-TEST-2", verifiedAt: null } };
  let updateCalled = false;
  try {
    await stub(CoinPurchase, "findOne", async () => null, async () => {
      await stub(ExpertBooking, "findOne", async () => booking, async () => {
        await stub(global, "fetch", async () => ({
          ok: true, status: 200,
          json: async () => ({ status: true, data: {
            status: "success", amount: 100, currency: "NGN", reference: "2CHAT-BOOK-TEST-2"
          } })
        }), async () => {
          await stub(ExpertBooking, "findOneAndUpdate", async () => { updateCalled = true; }, async () => {
            const req = await signedRequest({ event: "charge.success", data: { reference: "2CHAT-BOOK-TEST-2" } });
            const res = response();
            await controller.paystackWebhook(req, res);
            assert.equal(res.statusCode, 400);
            assert.equal(updateCalled, false);
          });
        });
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});
