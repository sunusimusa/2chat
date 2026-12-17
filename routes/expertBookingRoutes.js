"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const protect = require("../middleware/auth");
const controller = require("../controllers/expertBookingController");
const router = express.Router();

const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 12,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many booking requests. Try again later." }
});

router.use(protect);
router.post("/", bookingLimiter, controller.createBooking);
router.get("/me", controller.listMyBookings);
router.patch("/:id/respond", bookingLimiter, controller.respondBooking);
router.post("/:id/initialize-payment", bookingLimiter, controller.initializeBookingPayment);
router.post("/:id/verify-payment", bookingLimiter, controller.verifyBookingPayment);
router.post("/:id/cancel", bookingLimiter, controller.cancelBooking);
router.patch("/:id/complete", controller.completeBooking);

module.exports = router;
