const express = require("express");
const rateLimit = require("express-rate-limit");
const protect = require("../middleware/auth");
const controller = require("../controllers/intentNetworkController");

const router = express.Router();

const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many Intent Cards created. Try again later." }
});
const discoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many match searches. Try again later." }
});
const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many connection requests. Try again later." }
});

router.use(protect);
router.get("/cards", controller.listMyIntentCards);
router.post("/cards", createLimiter, controller.createIntentCard);
router.patch("/cards/:cardId", controller.updateMyIntentCard);
router.delete("/cards/:cardId", controller.deleteMyIntentCard);
router.get("/cards/:cardId/matches", discoveryLimiter, controller.discoverIntentMatches);
router.post("/cards/:cardId/requests", requestLimiter, controller.sendConnectionRequest);
router.get("/requests", controller.listConnectionRequests);
router.patch("/requests/:requestId/respond", controller.respondConnectionRequest);
router.patch("/requests/:requestId/cancel", controller.cancelConnectionRequest);

module.exports = router;
