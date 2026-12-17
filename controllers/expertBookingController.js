"use strict";

const crypto = require("crypto");
const mongoose = require("mongoose");
const ExpertBooking = require("../models/ExpertBooking");
const ExpertProfile = require("../models/ExpertProfile");
const User = require("../models/User");
const { initializePaystackTransaction, verifyPaystackTransaction } = require("../services/paystackService");
const { writeAdminAuditLog } = require("../utils/adminAudit");

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const validId = value => mongoose.isValidObjectId(value);
const publicBooking = booking => ({
  id: String(booking._id), serviceTitle: booking.serviceTitle, serviceMode: booking.serviceMode,
  sessionMode: booking.sessionMode, scheduledAt: booking.scheduledAt, durationMinutes: booking.durationMinutes || 60, learnerMessage: booking.learnerMessage,
  expertResponse: booking.expertResponse, amount: booking.amount, currency: booking.currency,
  status: booking.status, payment: { provider: booking.payment?.provider, reference: booking.payment?.reference,
    paidAt: booking.payment?.paidAt, verifiedAt: booking.payment?.verifiedAt, refundedAt: booking.payment?.refundedAt },
  cancellation: booking.cancellation, createdAt: booking.createdAt, updatedAt: booking.updatedAt
});

exports.createBooking = async (req, res) => {
  try {
    const { expertProfileId, scheduledAt, sessionMode, serviceMode: requestedMode, learnerMessage = "" } = req.body || {};
    if (!validId(expertProfileId)) return fail(res, 400, "Valid expert profile ID is required.");
    if (!["chat", "voice", "video"].includes(sessionMode)) return fail(res, 400, "Choose chat, voice or video.");
    if (typeof learnerMessage !== "string" || learnerMessage.length > 1000) return fail(res, 400, "Booking message is too long.");
    const date = new Date(scheduledAt);
    if (!Number.isFinite(date.getTime()) || date.getMinutes() !== 0 || date.getSeconds() !== 0 || date.getMilliseconds() !== 0 || date.getTime() < Date.now() + 30 * 60 * 1000 ||
        date.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
      return fail(res, 400, "Choose a booking time at least 30 minutes from now and within 90 days.");
    }
    if (req.user.isSuspended || req.user.deletionScheduledFor) return fail(res, 403, "Your account cannot create bookings.");
    const profile = await ExpertProfile.findOne({ _id: expertProfileId, status: "active" });
    if (!profile || String(profile.user) === String(req.user._id)) return fail(res, 404, "This expert service is unavailable.");
    const mode = profile.serviceMode === "both" ? requestedMode : profile.serviceMode;
    if (!["free", "paid"].includes(mode) || (profile.serviceMode !== "both" && mode !== profile.serviceMode)) return fail(res, 400, "Choose a service mode offered by this expert.");
    if (mode === "paid" && profile.verificationStatus !== "verified") {
      return fail(res, 403, "Paid bookings are available only from experts verified by 2Chat.");
    }
    if (profile.priceCurrency !== "NGN" && mode === "paid") {
      return fail(res, 400, "This booking currently supports NGN pricing only. The expert must set their price currency to NGN.");
    }
    const expert = await User.findOne({ _id: profile.user, isSuspended: { $ne: true }, deletionScheduledFor: null }).select("_id blockedUsers");
    if (!expert) return fail(res, 404, "This expert account is unavailable.");
    const viewerBlocksExpert = (req.user.blockedUsers || []).some(id => String(id) === String(expert._id));
    const expertBlocksViewer = (expert.blockedUsers || []).some(id => String(id) === String(req.user._id));
    if (viewerBlocksExpert || expertBlocksViewer) return fail(res, 404, "This expert service is unavailable.");
    const amount = mode === "free" ? 0 : Number(profile.priceAmount);
    if (mode === "paid" && (!Number.isFinite(amount) || amount <= 0)) return fail(res, 400, "This expert has not configured a valid price.");
    const slotStart = new Date(date.getTime() - 60 * 60 * 1000);
    const slotEnd = new Date(date.getTime() + 60 * 60 * 1000);
    const conflict = await ExpertBooking.findOne({ expert: profile.user, status: { $in: ["requested", "accepted", "payment_pending", "confirmed", "in_progress"] }, scheduledAt: { $gte: slotStart, $lt: slotEnd } }).select("_id");
    if (conflict) return fail(res, 409, "This expert already has a booking close to that time. Choose another time.");
    const booking = await ExpertBooking.create({
      learner: req.user._id, expert: profile.user, expertProfile: profile._id,
      serviceTitle: profile.title, serviceMode: mode, sessionMode, scheduledAt: date, durationMinutes: 60, activeSlotKey: String(profile.user) + ":" + date.toISOString(),
      learnerMessage: learnerMessage.trim(), amount, currency: "NGN", status: "requested"
    });
    return res.status(201).json({ success: true, booking: publicBooking(booking) });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, "That expert time slot has just been booked. Choose another time.");
    console.error("EXPERT BOOKING CREATE ERROR:", error.message);
    return fail(res, 500, "Could not create this booking.");
  }
};

exports.listMyBookings = async (req, res) => {
  try {
    const records = await ExpertBooking.find({ $or: [{ learner: req.user._id }, { expert: req.user._id }] })
      .sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, bookings: records.map(item => ({ ...publicBooking(item), viewerRole: String(item.expert) === String(req.user._id) ? "expert" : "learner" })) });
  } catch (error) {
    console.error("EXPERT BOOKING LIST ERROR:", error.message);
    return fail(res, 500, "Could not load bookings.");
  }
};

exports.respondBooking = async (req, res) => {
  try {
    if (!validId(req.params.id) || !["accepted", "declined"].includes(req.body?.status)) return fail(res, 400, "Invalid booking response.");
    const booking = await ExpertBooking.findOne({ _id: req.params.id, expert: req.user._id, status: "requested" });
    if (!booking) return fail(res, 404, "Pending booking not found.");
    booking.status = req.body.status === "declined" ? "declined" :
      (booking.serviceMode === "free" ? "confirmed" : "payment_pending");
    booking.expertResponse = typeof req.body.response === "string" ? req.body.response.trim().slice(0, 1000) : "";
    await booking.save();
    return res.json({ success: true, booking: publicBooking(booking) });
  } catch (error) {
    console.error("EXPERT BOOKING RESPONSE ERROR:", error.message);
    return fail(res, 500, "Could not update booking.");
  }
};

exports.initializeBookingPayment = async (req, res) => {
  let lockTime = null;
  let reservedBooking = null;
  try {
    if (!validId(req.params.id)) return fail(res, 400, "Invalid booking ID.");
    const booking = await ExpertBooking.findOne({ _id: req.params.id, learner: req.user._id });
    if (!booking) return fail(res, 404, "Booking not found.");
    if (booking.serviceMode !== "paid" || booking.status !== "payment_pending") return fail(res, 409, "This booking is not awaiting payment.");
    if (booking.payment?.authorizationUrl && booking.payment?.reference) {
      return res.json({ success: true, payment: { reference: booking.payment.reference, authorization_url: booking.payment.authorizationUrl } });
    }
    const user = await User.findById(req.user._id).select("email");
    if (!user?.email) return fail(res, 400, "Add a valid email to your 2Chat account before paying.");
    lockTime = new Date();
    reservedBooking = await ExpertBooking.findOneAndUpdate({
      _id: booking._id, learner: req.user._id, status: "payment_pending",
      $or: [{ "payment.initializingAt": null }, { "payment.initializingAt": { $lt: new Date(Date.now() - 5 * 60 * 1000) } }]
    }, { $set: { "payment.initializingAt": lockTime } }, { new: true });
    if (!reservedBooking) return fail(res, 409, "Payment initialization is already in progress. Wait a moment and refresh.");
    const reference = "2CHAT-BOOK-" + Date.now() + "-" + crypto.randomBytes(6).toString("hex").toUpperCase();
    const payment = await initializePaystackTransaction({
      email: user.email, amount: reservedBooking.amount, currency: reservedBooking.currency, reference,
      metadata: { type: "expert_booking", bookingId: String(reservedBooking._id), learnerId: String(reservedBooking.learner), expertId: String(reservedBooking.expert) }
    });
    reservedBooking.payment.reference = payment.reference || reference;
    reservedBooking.payment.authorizationUrl = payment.authorization_url;
    reservedBooking.payment.initializingAt = null;
    await reservedBooking.save();
    return res.json({ success: true, payment: { reference: reservedBooking.payment.reference, authorization_url: reservedBooking.payment.authorizationUrl } });
  } catch (error) {
    if (reservedBooking && lockTime) {
      await ExpertBooking.updateOne({ _id: reservedBooking._id, "payment.initializingAt": lockTime }, { $set: { "payment.initializingAt": null } }).catch(() => {});
    }
    console.error("EXPERT BOOKING PAYMENT INIT ERROR:", error.message);
    return fail(res, 502, "Could not initialize booking payment. Please try again.");
  }
};

async function verifyAndConfirm(booking) {
  const reference = booking.payment?.reference;
  if (!reference) throw new Error("Booking payment reference is missing.");
  const transaction = await verifyPaystackTransaction(reference);
  const expectedKobo = Math.round(booking.amount * 100);
  if (transaction.status !== "success" || Number(transaction.amount) !== expectedKobo ||
      String(transaction.currency).toUpperCase() !== booking.currency ||
      String(transaction.reference) !== reference) {
    throw new Error("Payment could not be verified against this booking.");
  }
  booking.payment.transactionId = String(transaction.id || "");
  booking.payment.paidAt = transaction.paid_at ? new Date(transaction.paid_at) : new Date();
  booking.payment.verifiedAt = new Date();
  booking.status = "confirmed";
  await booking.save();
  return booking;
}

exports.verifyBookingPayment = async (req, res) => {
  try {
    if (!validId(req.params.id)) return fail(res, 400, "Invalid booking ID.");
    const booking = await ExpertBooking.findOne({ _id: req.params.id, learner: req.user._id });
    if (!booking) return fail(res, 404, "Booking not found.");
    if (booking.status === "confirmed" && booking.payment?.verifiedAt) return res.json({ success: true, booking: publicBooking(booking) });
    if (booking.status !== "payment_pending") return fail(res, 409, "Booking is not awaiting payment verification.");
    const updated = await verifyAndConfirm(booking);
    return res.json({ success: true, booking: publicBooking(updated) });
  } catch (error) {
    console.error("EXPERT BOOKING PAYMENT VERIFY ERROR:", error.message);
    return fail(res, 402, "Payment is not verified yet. Do not retry payment until its status is checked.");
  }
};

exports.cancelBooking = async (req, res) => {
  try {
    if (!validId(req.params.id)) return fail(res, 400, "Invalid booking ID.");
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
    const booking = await ExpertBooking.findOne({ _id: req.params.id, $or: [{ learner: req.user._id }, { expert: req.user._id }] });
    if (!booking) return fail(res, 404, "Booking not found.");
    if (["requested", "accepted", "payment_pending"].includes(booking.status) && !booking.payment?.verifiedAt) {
      booking.status = "cancelled";
      booking.cancellation = { requestedBy: req.user._id, reason, requestedAt: new Date() };
      await booking.save();
      return res.json({ success: true, booking: publicBooking(booking), refundRequired: false });
    }
    if (booking.status === "confirmed" && booking.payment?.verifiedAt) {
      booking.status = "refund_requested";
      booking.cancellation = { requestedBy: req.user._id, reason, requestedAt: new Date() };
      await booking.save();
      return res.json({ success: true, booking: publicBooking(booking), refundRequired: true, message: "Refund request submitted for admin review." });
    }
    return fail(res, 409, "This booking cannot be cancelled in its current status.");
  } catch (error) {
    console.error("EXPERT BOOKING CANCEL ERROR:", error.message);
    return fail(res, 500, "Could not cancel booking.");
  }
};

exports.completeBooking = async (req, res) => {
  try {
    if (!validId(req.params.id)) return fail(res, 400, "Invalid booking ID.");
    const booking = await ExpertBooking.findOneAndUpdate(
      { _id: req.params.id, expert: req.user._id, status: "confirmed" },
      { $set: { status: "completed" }, $unset: { activeSlotKey: 1 } }, { new: true }
    );
    if (!booking) return fail(res, 409, "Only the assigned expert can complete a confirmed booking.");
    return res.json({ success: true, booking: publicBooking(booking) });
  } catch (error) {
    console.error("EXPERT BOOKING COMPLETE ERROR:", error.message);
    return fail(res, 500, "Could not complete booking.");
  }
};

exports.listRefundRequests = async (req, res) => {
  try {
    const requests = await ExpertBooking.find({ status: { $in: ["refund_requested", "refund_failed", "refund_attention"] } }).sort({ updatedAt: 1 }).limit(100)
      .populate("learner", "username email").populate("expert", "username").lean();
    return res.json({ success: true, requests: requests.map(item => ({ ...publicBooking(item), learner: item.learner, expert: item.expert })) });
  } catch (error) {
    console.error("EXPERT REFUND QUEUE ERROR:", error.message);
    return fail(res, 500, "Could not load refund requests.");
  }
};

exports.reviewRefundRequest = async (req, res) => {
  try {
    if (!validId(req.params.id) || !["approve", "reject"].includes(req.body?.decision)) return fail(res, 400, "Invalid refund decision.");
    const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 500) : "";
    const booking = await ExpertBooking.findOne({ _id: req.params.id, status: { $in: ["refund_requested", "refund_failed"] } });
    if (!booking) return fail(res, 409, "Refund request is no longer pending.");
    const isRetry = booking.status === "refund_failed";
    if (isRetry && booking.payment?.refundStatus !== "failed") {
      return fail(res, 409, "A new refund attempt is allowed only after Paystack explicitly confirms the previous attempt failed.");
    }

    if (req.body.decision === "reject") {
      const rejectFilter = { _id: booking._id, status: booking.status };
      if (isRetry) rejectFilter["payment.refundStatus"] = "failed";
      const rejected = await ExpertBooking.findOneAndUpdate(rejectFilter, { $set: {
        status: "refund_rejected",
        "cancellation.reviewedBy": req.admin._id,
        "cancellation.reviewedAt": new Date(),
        "cancellation.reviewNote": note
      } }, { new: true });
      if (!rejected) return fail(res, 409, "Refund request changed while it was being reviewed. Reload the queue.");
      await writeAdminAuditLog(req, { action: "expert_booking_refund_rejected", targetType: "expert_booking", targetId: rejected._id, summary: "Admin rejected expert booking refund", reason: note });
      return res.json({ success: true, status: rejected.status });
    }

    const reference = booking.payment?.reference;
    if (!reference || !booking.payment?.transactionId || !booking.payment?.verifiedAt) return fail(res, 409, "Verified payment transaction details are missing.");
    // A retry is allowed only after an explicit Paystack failure; each attempt gets a new unique reference.
    const refundReference = "2CHAT-REFUND-" + crypto.randomBytes(12).toString("hex").toUpperCase();
    const reserveFilter = { _id: booking._id, status: booking.status, "payment.verifiedAt": { $ne: null } };
    if (isRetry) {
      reserveFilter["payment.refundStatus"] = "failed";
      reserveFilter["payment.refundReference"] = { $nin: [null, ""] };
    } else {
      reserveFilter["payment.refundReference"] = { $in: [null, ""] };
    }
    const reserved = await ExpertBooking.findOneAndUpdate(
      reserveFilter,
      { $set: { status: "refund_processing", "payment.refundReference": refundReference, "payment.refundStatus": "pending",
        "cancellation.reviewedBy": req.admin._id, "cancellation.reviewedAt": new Date(), "cancellation.reviewNote": note } },
      { new: true }
    );
    if (!reserved) return fail(res, 409, "Refund request is already being processed or changed.");

    try {
      const { createPaystackRefund } = require("../services/paystackService");
      const refund = await createPaystackRefund({ transaction: reference, amount: Math.round(booking.amount * 100), currency: booking.currency,
        reference: refundReference, customer_note: note || "2Chat expert booking refund", merchant_note: "Expert booking " + String(booking._id) });
      const providerStatus = String(refund.status || "pending").toLowerCase();
      const set = { "payment.refundStatus": providerStatus };
      if (providerStatus === "failed") set.status = "refund_failed";\n      if (providerStatus === "needs-attention") set.status = "refund_attention";
      await ExpertBooking.updateOne({ _id: reserved._id, status: "refund_processing", "payment.refundReference": refundReference }, { $set: set });
      await writeAdminAuditLog(req, { action: "expert_booking_refund_initiated", targetType: "expert_booking", targetId: reserved._id, summary: "Paystack accepted the expert booking refund request; awaiting final confirmation", reason: note, metadata: { refundReference, providerStatus } });
      const responseStatus = providerStatus === "failed" ? "refund_failed" : providerStatus === "needs-attention" ? "refund_attention" : "refund_processing";
      return res.json({ success: true, status: responseStatus,
        message: providerStatus === "failed" ? "Paystack reported that this refund attempt failed. Review the failed attempt before retrying." :
          providerStatus === "needs-attention" ? "Paystack requires manual attention. Resolve it in the Paystack Dashboard; do not retry automatically." :
          "Refund accepted by Paystack and is awaiting final confirmation." });
    } catch (providerError) {
      // A webhook may have completed the refund while the HTTP response was lost.
      // Only mark attention if this exact attempt is still pending; never overwrite a completed webhook.
      await ExpertBooking.updateOne({ _id: reserved._id, status: "refund_processing", "payment.refundReference": refundReference }, { $set: {
        status: "refund_attention",
        "payment.refundStatus": "needs-attention",
        "cancellation.reviewNote": (note ? note + " | " : "") + "Paystack response uncertain; reconcile in the Paystack Dashboard before retrying."
      } });
      await writeAdminAuditLog(req, { action: "expert_booking_refund_outcome_uncertain", targetType: "expert_booking", targetId: reserved._id, summary: "Paystack refund outcome is uncertain; manual reconciliation required", reason: providerError.message, metadata: { refundReference } });
      console.error("PAYSTACK REFUND OUTCOME UNCERTAIN:", providerError.message);
      return fail(res, 502, "Paystack's response was uncertain. Do not retry automatically; reconcile this transaction in the Paystack Dashboard first.");
    }
  } catch (error) {
    console.error("EXPERT REFUND REVIEW ERROR:", error.message);
    return fail(res, 500, "Could not review refund request.");
  }
};

module.exports = exports;
