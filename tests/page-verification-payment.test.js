const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Page = require("../models/Page");
const PageVerificationPayment = require("../models/PageVerificationPayment");
const paystackService = require("../services/paystackService");
const controller = require("../controllers/pageController");

function responseRecorder() {
    return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

function setupPaymentFlow(t, options = {}) {
    const originals = {
        paymentFindOne: PageVerificationPayment.findOne,
        paymentFindOneAndUpdate: PageVerificationPayment.findOneAndUpdate,
        paymentFindById: PageVerificationPayment.findById,
        pageFindOneAndUpdate: Page.findOneAndUpdate,
        verify: paystackService.verifyPaystackTransaction
    };
    t.after(() => {
        PageVerificationPayment.findOne = originals.paymentFindOne;
        PageVerificationPayment.findOneAndUpdate = originals.paymentFindOneAndUpdate;
        PageVerificationPayment.findById = originals.paymentFindById;
        Page.findOneAndUpdate = originals.pageFindOneAndUpdate;
        paystackService.verifyPaystackTransaction = originals.verify;
    });
    const ownerId = new mongoose.Types.ObjectId();
    const pageId = new mongoose.Types.ObjectId();
    const paymentId = new mongoose.Types.ObjectId();
    const reference = "2CHAT-PAGE-VERIFY-TEST-001";
    const page = { _id: pageId, ownerId, pageStatus: "active", verificationStatus: "payment_pending", verificationExpiresAt: null };
    const payment = { _id: paymentId, userId: ownerId, pageId, reference, status: "pending", periodStartsAt: null, periodEndsAt: null, transactionId: "", paidAt: null };
    let failPageActivation = options.failPageActivation || 0;
    let failPaymentFinalization = options.failPaymentFinalization || 0;

    PageVerificationPayment.findOne = async filter =>
        filter.reference === reference && String(filter.userId) === String(ownerId) ? payment : null;
    PageVerificationPayment.findById = () => ({ lean: async () => ({ ...payment }) });
    PageVerificationPayment.findOneAndUpdate = async (filter, update) => {
        if (String(filter._id) !== String(paymentId) || payment.status !== filter.status) return null;
        if (filter.status === "processing" && update.$set.status === "paid" && failPaymentFinalization > 0) {
            failPaymentFinalization -= 1;
            return null;
        }
        Object.assign(payment, update.$set);
        return { ...payment };
    };
    Page.findOneAndUpdate = async (filter, update) => {
        if (String(filter._id) !== String(pageId) || String(filter.ownerId) !== String(ownerId) || filter.pageStatus !== "active") return null;
        const eligible = page.verificationStatus === "payment_pending" ||
            (page.verificationStatus === "approved" && page.verificationExpiresAt?.getTime() === payment.periodEndsAt?.getTime());
        if (!eligible || failPageActivation > 0) {
            if (failPageActivation > 0) failPageActivation -= 1;
            return null;
        }
        Object.assign(page, update.$set);
        return { ...page };
    };
    paystackService.verifyPaystackTransaction = async () => ({
        status: "success", amount: 500000, currency: "NGN", reference, id: 98765, paid_at: "2026-12-25T10:00:00.000Z"
    });
    return { ownerId, reference, payment, page };
}

async function verify(ownerId, reference) {
    const res = responseRecorder();
    await controller.verifyPageVerificationPayment({ user: { _id: ownerId }, body: { reference } }, res);
    return res;
}

test("paid Page verification activates the Page and finalizes the payment", async t => {
    const state = setupPaymentFlow(t);
    const res = await verify(state.ownerId, state.reference);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(state.payment.status, "paid");
    assert.equal(state.page.verificationStatus, "approved");
    assert.ok(state.payment.periodEndsAt instanceof Date);
    assert.equal(state.page.verificationExpiresAt.getTime(), state.payment.periodEndsAt.getTime());
});

test("a temporary Page activation failure remains recoverable on retry", async t => {
    const state = setupPaymentFlow(t, { failPageActivation: 1 });
    const first = await verify(state.ownerId, state.reference);
    assert.equal(first.statusCode, 409);
    assert.equal(state.payment.status, "processing");
    assert.equal(state.page.verificationStatus, "payment_pending");
    const second = await verify(state.ownerId, state.reference);
    assert.equal(second.statusCode, 200);
    assert.equal(state.payment.status, "paid");
    assert.equal(state.page.verificationStatus, "approved");
});

test("a payment-record finalization failure can reconcile without extending the period", async t => {
    const state = setupPaymentFlow(t, { failPaymentFinalization: 1 });
    const first = await verify(state.ownerId, state.reference);
    assert.equal(first.statusCode, 503);
    assert.equal(state.payment.status, "processing");
    assert.equal(state.page.verificationStatus, "approved");
    const originalExpiry = state.payment.periodEndsAt.getTime();
    const second = await verify(state.ownerId, state.reference);
    assert.equal(second.statusCode, 200);
    assert.equal(state.payment.status, "paid");
    assert.equal(state.page.verificationExpiresAt.getTime(), originalExpiry);
});

test("a mismatched Paystack amount does not activate the Page", async t => {
    const state = setupPaymentFlow(t);
    paystackService.verifyPaystackTransaction = async () => ({
        status: "success", amount: 499999, currency: "NGN", reference: state.reference
    });
    const res = await verify(state.ownerId, state.reference);
    assert.equal(res.statusCode, 400);
    assert.equal(state.payment.status, "pending");
    assert.equal(state.page.verificationStatus, "payment_pending");
});
