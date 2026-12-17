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
      expertProfileId: profile._id, scheduledAt: futureHour(), sessionMode: "chat"
    } }, res);
    assert.equal(res.statusCode, 403);
  });
});


test("refund rejection uses an atomic state transition and cannot overwrite a concurrent approval", async () => {
  const booking = { _id: "507f1f77bcf86cd799439013", status: "refund_requested",
    payment: { reference: "2CHAT-BOOK-REF", transactionId: "123", verifiedAt: new Date() } };
  let updateFilter;
  const AdminAuditLog = require("../models/AdminAuditLog");
  await stub(ExpertBooking, "findOne", async () => booking, async () => {
    await stub(ExpertBooking, "findOneAndUpdate", async filter => { updateFilter = filter; return null; }, async () => {
      await stub(AdminAuditLog, "create", async () => ({}), async () => {
        const res = response();
        await controller.reviewRefundRequest({ params: { id: booking._id }, body: { decision: "reject", note: "Not eligible" },
          admin: { _id: "507f1f77bcf86cd799439014" } }, res);
        assert.equal(res.statusCode, 409);
        assert.equal(updateFilter.status, "refund_requested");
      });
    });
  });
});

test("failed Paystack refund retry is restricted to an explicitly failed previous attempt", async () => {
  const booking = { _id: "507f1f77bcf86cd799439015", status: "refund_failed",
    payment: { reference: "2CHAT-BOOK-REF-FAILED", transactionId: "456", verifiedAt: new Date(),
      refundReference: "2CHAT-REFUND-OLD", refundStatus: "needs-attention" } };
  let reserveCalled = false;
  await stub(ExpertBooking, "findOne", async () => booking, async () => {
    await stub(ExpertBooking, "findOneAndUpdate", async () => { reserveCalled = true; }, async () => {
      const res = response();
      await controller.reviewRefundRequest({ params: { id: booking._id }, body: { decision: "approve" },
        admin: { _id: "507f1f77bcf86cd799439014" } }, res);
      assert.equal(res.statusCode, 409);
      assert.equal(reserveCalled, false);
      assert.match(res.body.message, /only after Paystack explicitly confirms/);
    });
  });
});

test("legacy non-NGN expert prices cannot enter the NGN-only booking checkout", async () => {
  const profile = { _id: "507f1f77bcf86cd799439012", user: "507f191e810c19729de860ea",
    title: "Mentor", serviceMode: "paid", verificationStatus: "verified", priceCurrency: "USD", priceAmount: 50 };
  let userRead = false;
  await stub(ExpertProfile, "findOne", async () => profile, async () => {
    await stub(User, "findOne", () => { userRead = true; }, async () => {
      const res = response();
      await controller.createBooking({ user: { _id: "507f1f77bcf86cd799439011", blockedUsers: [] }, body: {
        expertProfileId: profile._id, scheduledAt: futureHour(), sessionMode: "chat", serviceMode: "paid"
      } }, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /NGN pricing only/);
      assert.equal(userRead, false);
    });
  });
});


test("expert acceptance moves paid bookings to payment_pending and free bookings to confirmed", async () => {
  for (const serviceMode of ["paid", "free"]) {
    const booking = {
      _id: "507f1f77bcf86cd799439016", serviceMode, status: "requested", expertResponse: "",
      save: async function() {}
    };
    await stub(ExpertBooking, "findOne", async () => booking, async () => {
      const res = response();
      await controller.respondBooking({
        params: { id: booking._id }, user: { _id: "expert-1" },
        body: { status: "accepted", response: "I can help with this." }
      }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(booking.status, serviceMode === "paid" ? "payment_pending" : "confirmed");
      assert.equal(booking.expertResponse, "I can help with this.");
    });
  }
});

test("expert decline closes a requested booking without making it payable", async () => {
  const booking = { _id: "507f1f77bcf86cd799439017", serviceMode: "paid", status: "requested",
    save: async function() {} };
  await stub(ExpertBooking, "findOne", async () => booking, async () => {
    const res = response();
    await controller.respondBooking({
      params: { id: booking._id }, user: { _id: "expert-1" }, body: { status: "declined" }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(booking.status, "declined");
  });
});

test("unpaid booking cancellation closes the slot without creating a refund", async () => {
  const booking = { _id: "507f1f77bcf86cd799439018", status: "payment_pending", payment: {},
    cancellation: {}, save: async function() {} };
  await stub(ExpertBooking, "findOne", async () => booking, async () => {
    const res = response();
    await controller.cancelBooking({
      params: { id: booking._id }, user: { _id: "learner-1" },
      body: { reason: "Schedule changed" }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(booking.status, "cancelled");
    assert.equal(res.body.refundRequired, false);
    assert.equal(booking.cancellation.reason, "Schedule changed");
  });
});

test("verified paid booking cancellation enters the admin refund review queue", async () => {
  const booking = { _id: "507f1f77bcf86cd799439019", status: "confirmed",
    payment: { verifiedAt: new Date() }, cancellation: {}, save: async function() {} };
  await stub(ExpertBooking, "findOne", async () => booking, async () => {
    const res = response();
    await controller.cancelBooking({
      params: { id: booking._id }, user: { _id: "learner-1" },
      body: { reason: "Cannot attend" }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(booking.status, "refund_requested");
    assert.equal(res.body.refundRequired, true);
  });
});

test("only the assigned expert can complete a confirmed booking and release its slot", async () => {
  let filter, update;
  const completed = { _id: "507f1f77bcf86cd799439020", status: "completed" };
  await stub(ExpertBooking, "findOneAndUpdate", async (query, changes) => {
    filter = query; update = changes; return completed;
  }, async () => {
    const res = response();
    await controller.completeBooking({
      params: { id: completed._id }, user: { _id: "expert-1" }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(filter.expert, "expert-1");
    assert.equal(filter.status, "confirmed");
    assert.equal(update.$set.status, "completed");
    assert.equal(update.$unset.activeSlotKey, 1);
  });
});

test("booking history is scoped to the authenticated learner or expert", async () => {
  let filter;
  const query = {
    sort() { return this; }, limit() { return this; },
    lean: async () => []
  };
  await stub(ExpertBooking, "find", value => { filter = value; return query; }, async () => {
    const res = response();
    await controller.listMyBookings({ user: { _id: "member-1" } }, res);
    assert.deepEqual(filter.$or, [{ learner: "member-1" }, { expert: "member-1" }]);
    assert.deepEqual(res.body.bookings, []);
  });
});
