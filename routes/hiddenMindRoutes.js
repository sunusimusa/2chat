"use strict";
const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const auth = require("../middleware/hiddenMindAuth");
const controller = require("../controllers/hiddenMindController");

const startLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false });
const submitLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

router.post("/start", startLimiter, (req, res, next) => {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) return auth(req, res, next);
  return controller.start(req, res);
}, controller.start);
router.get("/session", auth, controller.resume);
router.post("/submit", auth, submitLimiter, controller.submit);
router.post("/exit", auth, controller.exit);
router.post("/claim-guest", require("../middleware/auth"), controller.claimGuest);
router.get("/share/:shareId", controller.share);

module.exports = router;
