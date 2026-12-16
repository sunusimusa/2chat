"use strict";
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const protect = require("../middleware/auth");
const controller = require("../controllers/professionalConnectionController");
const connectLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Too many connection invitations. Try again later." } });
router.use(protect);
router.get("/members/:username", controller.getPublicProfile);
router.post("/members/:username/connect", connectLimiter, controller.sendRequest);
router.patch("/invitations/:requestId", controller.respondRequest);
router.delete("/members/:username/connection", controller.removeConnection);
router.get("/me", controller.listMyNetwork);
module.exports = router;
