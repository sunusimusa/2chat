"use strict";

const express = require("express");
const rateLimit = require("express-rate-limit");
const protect = require("../middleware/auth");
const controller = require("../controllers/expertController");

const router = express.Router();
const writeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 8,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many expert profile changes. Try again later." }
});
const discoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 40,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many expert searches. Try again later." }
});

router.use(protect);
router.get("/me", controller.getMyProfile);
router.post("/me/verification-request", writeLimiter, controller.submitVerificationRequest);
router.put("/me", writeLimiter, controller.createOrUpdateProfile);
router.patch("/me/status", writeLimiter, controller.updateStatus);
router.get("/discover", discoveryLimiter, controller.discoverExperts);
router.get("/:expertId", controller.getExpertProfile);

module.exports = router;
