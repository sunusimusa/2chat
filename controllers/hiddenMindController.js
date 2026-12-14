"use strict";
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const HiddenMindSession = require("../models/HiddenMindSession");
const { MAX_VAULTS, createChallenge, publicChallenge } = require("../services/hiddenMindService");

const GUEST_LIMIT = 2;
const RETRY_MS = 30 * 60 * 1000;

function issueGuestToken(session) {
  return jwt.sign({
    purpose: "2chat-hidden-mind-guest",
    sessionId: String(session._id),
    guestId: session.guestId
  }, process.env.JWT_SECRET, { expiresIn: "30d" });
}

function status(session, isGuest) {
  return {
    currentBox: session.currentBox,
    score: session.score,
    failures: session.failures,
    blockedUntil: session.blockedUntil,
    completedBoxes: session.completedBoxes,
    guest: isGuest,
    guestName: isGuest ? "GUEST" : null,
    registrationRequired: isGuest && session.currentBox >= 3
  };
}

async function ensureChallenge(session) {
  const choices = session.challenge && Array.isArray(session.challenge.choices) ? session.challenge.choices : [];
  const challengeIsValid = session.challenge &&
    session.challenge.box === session.currentBox &&
    typeof session.challenge.id === "string" && session.challenge.id.length > 0 &&
    typeof session.challenge.expression === "string" && session.challenge.expression.length > 0 &&
    (session.currentBox <= 6 ? choices.length === 4 && choices.includes(session.challenge.answer) : session.challenge.requiresTypedAnswer === true);
  if (!challengeIsValid) {
    session.challenge = createChallenge(session.currentBox);
    await session.save();
  }
  return session.challenge;
}

exports.start = async (req, res) => {
  try {
    if (req.user) {
      let session = await HiddenMindSession.findOne({ userId: req.user._id });
      if (!session) session = await HiddenMindSession.create({ userId: req.user._id });
      if (session.currentBox <= MAX_VAULTS) await ensureChallenge(session);
      return res.json({ success: true, token: null, status: status(session, false), challenge: session.challenge ? publicChallenge(session.challenge) : null });
    }
    const guestId = crypto.randomBytes(24).toString("hex");
    const session = await HiddenMindSession.create({ guestId, guestName: "GUEST" });
    await ensureChallenge(session);
    return res.status(201).json({
      success: true,
      token: issueGuestToken(session),
      guestId,
      status: status(session, true),
      challenge: publicChallenge(session.challenge)
    });
  } catch (error) {
    console.error("HIDDEN MIND START ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to start Hidden Mind." });
  }
};

exports.resume = async (req, res) => {
  try {
    let session = req.hiddenMindSession;
    if (!session && req.user) {
      session = await HiddenMindSession.findOne({ userId: req.user._id });
      if (!session) session = await HiddenMindSession.create({ userId: req.user._id });
    }
    if (!session) return res.status(404).json({ success: false, message: "Hidden Mind progress not found." });
    if (session.currentBox <= MAX_VAULTS) await ensureChallenge(session);
    return res.json({
      success: true,
      token: req.hiddenMindGuest ? undefined : null,
      status: status(session, req.hiddenMindGuest),
      challenge: session.currentBox <= MAX_VAULTS ? publicChallenge(session.challenge) : null
    });
  } catch (error) {
    console.error("HIDDEN MIND RESUME ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to resume Hidden Mind." });
  }
};

exports.submit = async (req, res) => {
  try {
    const session = req.hiddenMindSession;
    if (!session) return res.status(404).json({ success: false, message: "Start a Hidden Mind session first." });
    if (session.blockedUntil && session.blockedUntil > new Date()) {
      return res.status(429).json({ success: false, blockedUntil: session.blockedUntil, message: "This vault is locked temporarily. Try again when the timer ends." });
    }
    session.blockedUntil = null;
    if (session.currentBox > MAX_VAULTS) return res.status(409).json({ success: false, message: "All vaults have been completed." });
    if (req.hiddenMindGuest && session.currentBox > GUEST_LIMIT) {
      return res.status(403).json({ success: false, registrationRequired: true, message: "Create an account to unlock Vault 3." });
    }
    const challenge = session.challenge;
    if (!challenge || req.body.challengeId !== challenge.id) {
      return res.status(409).json({ success: false, message: "This vault challenge has expired. Reload the vault." });
    }
    const answer = Number(req.body.answer);
    const success = Number.isSafeInteger(answer) && answer === challenge.answer && (session.currentBox > 6 || challenge.choices.includes(answer));

    if (!success) {
      session.failures += 1;
      let resetToBoxOne = false;
      if (session.failures >= 4) {
        session.currentBox = 1;
        session.score = 0;
        session.completedBoxes = [];
        session.failures = 0;
        session.challenge = createChallenge(1);
        session.blockedUntil = new Date(Date.now() + RETRY_MS);
        resetToBoxOne = true;
      }
      await session.save();
      return res.status(400).json({
        success: false,
        failed: true,
        failures: session.failures,
        resetToBoxOne,
        blockedUntil: session.blockedUntil,
        message: resetToBoxOne ? "Four failed attempts. Progress has returned to Vault 1 and this game is paused for 30 minutes." : "Incorrect code. Check your calculation and try again."
      });
    }

    const box = session.currentBox;
    const points = box * 10 + (box <= 6 ? 25 : box <= 12 ? 50 : box <= 18 ? 75 : box <= 24 ? 100 : 150);
    session.score += points;
    if (!session.completedBoxes.includes(box)) session.completedBoxes.push(box);
    const shareId = crypto.randomBytes(12).toString("hex");
    session.lastResult = { box, points, completedAt: new Date(), shareId };
    session.shares.push({ shareId, box, points, completedAt: session.lastResult.completedAt });
    session.currentBox = box + 1;
    session.failures = 0;
    session.blockedUntil = null;
    session.challenge = session.currentBox <= MAX_VAULTS ? createChallenge(session.currentBox) : null;
    await session.save();

    return res.json({
      success: true,
      unlocked: true,
      box,
      points,
      totalScore: session.score,
      displayName: req.user ? req.user.username : "GUEST",
      shareUrl: "/hidden-mind-share.html?share=" + session.lastResult.shareId,
      nextBox: session.currentBox <= MAX_VAULTS ? session.currentBox : null,
      registrationRequired: req.hiddenMindGuest && session.currentBox >= 3,
      completed: session.currentBox > MAX_VAULTS,
      challenge: session.challenge ? publicChallenge(session.challenge) : null
    });
  } catch (error) {
    console.error("HIDDEN MIND SUBMIT ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to verify this vault." });
  }
};

exports.claimGuest = async (req, res) => {
  try {
    const guestId = String(req.body.guestId || "");
    if (!/^[a-f0-9]{48}$/.test(guestId)) return res.status(400).json({ success: false, message: "Guest progress token is invalid." });
    const guest = await HiddenMindSession.findOne({ guestId, userId: null });
    if (!guest || guest.expiresAt <= new Date()) return res.status(404).json({ success: false, message: "Guest progress not found." });
    let account = await HiddenMindSession.findOne({ userId: req.user._id });
    if (account && String(account._id) !== String(guest._id)) {
      return res.status(409).json({ success: false, message: "This account already has Hidden Mind progress." });
    }
    guest.userId = req.user._id;
    guest.guestId = null;
    guest.guestName = "";
    await guest.save();
    return res.json({ success: true, message: "Guest progress linked to your 2Chat account.", status: status(guest, false) });
  } catch (error) {
    console.error("HIDDEN MIND CLAIM ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to save guest progress." });
  }
};

exports.exit = async (req, res) => {
  try {
    const session = req.hiddenMindSession;
    if (!session) return res.json({ success: true, preserved: true });
    // Leaving the game is not a reset. Keep the current vault, challenge,
    // score, completed vaults, failure count and cooldown exactly as saved.
    return res.json({
      success: true,
      preserved: true,
      message: "Your Hidden Mind progress has been saved."
    });
  } catch (error) {
    console.error("HIDDEN MIND EXIT ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to close this run." });
  }
};

exports.share = async (req, res) => {
  try {
    const shareId = String(req.params.shareId || "");
    const session = await HiddenMindSession.findOne({ "shares.shareId": shareId }).populate("userId", "username");
    const result = session?.shares?.find(item => item.shareId === shareId);
    if (!session || !result) return res.status(404).json({ success: false, message: "Shared vault result not found." });
    return res.json({ success: true, result: { displayName: session.userId?.username || "GUEST", box: result.box, points: result.points, completedAt: result.completedAt } });
  } catch (error) {
    console.error("HIDDEN MIND SHARE ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load this shared result." });
  }
};
