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


test("refund webhook requires the exact refund reference, amount and currency before marking refunded", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-1", amount: 5000, currency: "NGN", status: "refund_processing",
    payment: { reference: "2CHAT-BOOK-REF", refundReference: "2CHAT-REFUND-EXPECTED", refundStatus: "pending" } };
  let updateFilter;
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async filter => { updateFilter = filter; return { _id: booking._id }; }, async () => {
        const req = await signedRequest({ event: "refund.processed", data: {
          transaction_reference: "2CHAT-BOOK-REF", refund_reference: "2CHAT-REFUND-EXPECTED",
          amount: "500000", currency: "NGN", status: "processed"
        } });
        const res = response();
        await controller.paystackWebhook(req, res);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(updateFilter.status.$in, ["refund_processing", "refund_attention"]);
        assert.equal(updateFilter["payment.refundReference"], "2CHAT-REFUND-EXPECTED");
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});

test("refund webhook rejects a different refund reference without updating booking", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-2", amount: 5000, currency: "NGN", status: "refund_processing",
    payment: { reference: "2CHAT-BOOK-REF-2", refundReference: "2CHAT-REFUND-CORRECT", refundStatus: "pending" } };
  let updateCalled = false;
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async () => { updateCalled = true; }, async () => {
        const req = await signedRequest({ event: "refund.processed", data: {
          transaction_reference: "2CHAT-BOOK-REF-2", refund_reference: "2CHAT-REFUND-WRONG",
          amount: "500000", currency: "NGN", status: "processed"
        } });
        const res = response();
        await controller.paystackWebhook(req, res);
        assert.equal(res.statusCode, 409);
        assert.equal(updateCalled, false);
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});

test("late pending refund webhook cannot reverse a completed refund", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-3", amount: 5000, currency: "NGN", status: "refunded",
    payment: { reference: "2CHAT-BOOK-REF-3", refundReference: "2CHAT-REFUND-3", refundStatus: "processed" } };
  let updateCalled = false;
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async () => { updateCalled = true; }, async () => {
        const req = await signedRequest({ event: "refund.pending", data: {
          transaction_reference: "2CHAT-BOOK-REF-3", refund_reference: "2CHAT-REFUND-3",
          amount: "500000", currency: "NGN", status: "pending"
        } });
        const res = response();
        await controller.paystackWebhook(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(updateCalled, false);
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});


test("invalid Paystack webhook signature is rejected before database reads", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  let databaseRead = false;
  try {
    await stub(ExpertBooking, "findOne", async () => { databaseRead = true; }, async () => {
      const req = await signedRequest({ event: "refund.processed", data: {} });
      req.headers["x-paystack-signature"] = "00".repeat(64);
      const res = response();
      await controller.paystackWebhook(req, res);
      assert.equal(res.statusCode, 401);
      assert.equal(databaseRead, false);
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});

test("refund webhook rejects a mismatched refund amount before changing booking status", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-4", amount: 5000, currency: "NGN", status: "refund_processing",
    payment: { reference: "2CHAT-BOOK-REF-4", refundReference: "2CHAT-REFUND-4", refundStatus: "processing" } };
  let updateCalled = false;
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async () => { updateCalled = true; }, async () => {
        const req = await signedRequest({ event: "refund.processed", data: {
          transaction_reference: "2CHAT-BOOK-REF-4", refund_reference: "2CHAT-REFUND-4",
          amount: "499999", currency: "NGN", status: "processed"
        } });
        const res = response();
        await controller.paystackWebhook(req, res);
        assert.equal(res.statusCode, 400);
        assert.equal(updateCalled, false);
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});


test("Paystack refund.failed moves the booking into an explicit failed state", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-failed", amount: 5000, currency: "NGN", status: "refund_processing",
    payment: { reference: "2CHAT-BOOK-FAILED", refundReference: "2CHAT-REFUND-FAILED", refundStatus: "processing" } };
  let update;
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async (_filter, updateDoc) => { update = updateDoc; return { _id: booking._id }; }, async () => {
        const req = await signedRequest({ event: "refund.failed", data: {
          transaction_reference: "2CHAT-BOOK-FAILED", refund_reference: "2CHAT-REFUND-FAILED",
          amount: "500000", currency: "NGN", status: "failed"
        } });
        const res = response();
        await controller.paystackWebhook(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(update.$set.status, "refund_failed");
        assert.equal(update.$set["payment.refundStatus"], "failed");
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});


test("Paystack refund.needs-attention is visible as manual attention and can resume on a later processing event", async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "test-webhook-secret";
  const booking = { _id: "booking-refund-attention", amount: 5000, currency: "NGN", status: "refund_processing",
    payment: { reference: "2CHAT-BOOK-ATTENTION", refundReference: "2CHAT-REFUND-ATTENTION", refundStatus: "processing" } };
  const updates = [];
  try {
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      await stub(ExpertBooking, "findOneAndUpdate", async (filter, update) => {
        updates.push({ filter, update });
        booking.status = update.$set.status;
        booking.payment.refundStatus = update.$set["payment.refundStatus"];
        return { _id: booking._id };
      }, async () => {
        const attention = response();
        await controller.paystackWebhook(await signedRequest({ event: "refund.needs-attention", data: {
          transaction_reference: "2CHAT-BOOK-ATTENTION", refund_reference: "2CHAT-REFUND-ATTENTION",
          amount: "500000", currency: "NGN", status: "needs-attention"
        } }), attention);
        assert.equal(attention.statusCode, 200);
        assert.equal(booking.status, "refund_attention");

        const resumed = response();
        await controller.paystackWebhook(await signedRequest({ event: "refund.processing", data: {
          transaction_reference: "2CHAT-BOOK-ATTENTION", refund_reference: "2CHAT-REFUND-ATTENTION",
          amount: "500000", currency: "NGN", status: "processing"
        } }), resumed);
        assert.equal(resumed.statusCode, 200);
        assert.equal(booking.status, "refund_processing");
        assert.equal(updates.length, 2);
        assert.deepEqual(updates[1].filter.status.$in, ["refund_processing", "refund_attention"]);
      });
    });
  } finally {
    if (previous === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previous;
  }
});
