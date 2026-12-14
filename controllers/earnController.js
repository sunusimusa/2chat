const EarnLedger = require("../models/EarnLedger");
const Post = require("../models/Post");
const ShortVideo = require("../models/ShortVideo");
const earnPolicy = require("../config/earnPolicy");
const EarnQuizAttempt = require("../models/EarnQuizAttempt");
const dailyQuiz = require("../config/dailyEarnQuiz");

const TIME_ZONE = "Africa/Lagos";

function nigeriaDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function nigeriaDayWindow(date = new Date()) {
  const key = nigeriaDayKey(date);
  const [year, month, day] = key.split("-").map(Number);
  // Nigeria uses UTC+1; calculate the local calendar day as UTC bounds.
  const start = new Date(Date.UTC(year, month - 1, day) - 60 * 60 * 1000);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000), key };
}

async function recordReward({ userId, type, points, idempotencyKey, metadata = {} }) {
  try {
    await EarnLedger.create({ userId, type, points, idempotencyKey, metadata });
    return true;
  } catch (error) {
    if (error && error.code === 11000) return false;
    throw error;
  }
}

async function syncAutomaticCommunityTasks(user) {
  const { start, end, key } = nigeriaDayWindow();
  const userId = user._id;
  const tasks = [];

  const [approvedPost, approvedShort] = await Promise.all([
    Post.findOne({
      userId,
      moderationStatus: { $nin: ["rejected", "removed"] },
      isRemoved: { $ne: true },
      createdAt: { $gte: start, $lt: end }
    }).select("_id").sort({ createdAt: 1 }).lean(),
    ShortVideo.findOne({
      userId, moderationStatus: "approved",
      createdAt: { $gte: start, $lt: end }
    }).select("_id").sort({ createdAt: 1 }).lean()
  ]);

  if (approvedPost) {
    const awarded = await recordReward({
      userId, type: "community_post", points: earnPolicy.points.communityTask,
      idempotencyKey: "community-post:" + userId + ":" + key,
      metadata: { contentId: String(approvedPost._id), day: key }
    });
    tasks.push({ id: "post", title: "Publish a Post", points: earnPolicy.points.communityTask, status: awarded ? "completed" : "already_completed" });
  } else {
    tasks.push({ id: "post", title: "Publish a Post", points: earnPolicy.points.communityTask, status: "in_progress" });
  }

  if (approvedShort) {
    const awarded = await recordReward({
      userId, type: "community_short", points: earnPolicy.points.communityTask,
      idempotencyKey: "community-short:" + userId + ":" + key,
      metadata: { contentId: String(approvedShort._id), day: key }
    });
    tasks.push({ id: "short", title: "Publish an approved Short", points: earnPolicy.points.communityTask, status: awarded ? "completed" : "already_completed" });
  } else {
    tasks.push({ id: "short", title: "Publish an approved Short", points: earnPolicy.points.communityTask, status: "in_progress" });
  }
  return tasks;
}

async function syncProfileCompletion(user) {
  const hasNames = Boolean(String(user.firstName || "").trim() && String(user.lastName || "").trim());
  const hasBio = String(user.bio || "").trim().length >= 20;
  const hasPhoto = Boolean(user.avatar && user.avatar !== "/images/default.png");
  const eligible = hasNames && hasBio && hasPhoto;
  if (eligible) await recordReward({ userId: user._id, type: "profile_completion", points: 30, idempotencyKey: "profile-completion:" + user._id, metadata: { criteria: ["firstName", "lastName", "bio", "avatar"] } });
  const completed = Boolean(await EarnLedger.exists({ userId: user._id, type: "profile_completion" }));
  return { id: "profile", title: "Complete your profile", points: 30, status: completed ? "completed" : "in_progress", eligible };
}
function getTodayQuiz() {
  const { key } = nigeriaDayWindow();
  return { day: key, question: dailyQuiz[Number(key.replace(/-/g, "")) % dailyQuiz.length] };
}
async function getBalance(userId) {
  const result = await EarnLedger.aggregate([
    { $match: { userId } },
    { $group: { _id: null, points: { $sum: "$points" } } }
  ]);
  return Number(result[0]?.points || 0);
}

exports.getEarnSummary = async (req, res) => {
  try {
    const { key } = nigeriaDayWindow();
    const userId = req.user._id;
    const [points, checkIn, todayPost, todayShort, profileCompletion] = await Promise.all([
      getBalance(userId),
      EarnLedger.exists({ userId, type: "daily_checkin", "metadata.day": key }),
      EarnLedger.exists({ userId, type: "community_post", "metadata.day": key }),
      EarnLedger.exists({ userId, type: "community_short", "metadata.day": key }),
      EarnLedger.exists({ userId, type: "profile_completion" })
    ]);
    return res.json({
      success: true,
      points,
      day: key,
      checkIn: { points: earnPolicy.points.dailyCheckIn, completed: Boolean(checkIn) },
      profileCompletion: { points: 30, completed: Boolean(profileCompletion) },
      profileCompletion: { points: 30, completed: Boolean(profileCompletion) },
      communityTasks: [
        { id: "post", title: "Publish a Post", points: earnPolicy.points.communityTask, completed: Boolean(todayPost), automatic: true },
        { id: "short", title: "Publish an approved Short", points: earnPolicy.points.communityTask, completed: Boolean(todayShort), automatic: true }
      ],
      coinConversion: { enabled: false, message: "2Chat Coin conversion is not active. Points remain separate from Wallet coins." }
    });
  } catch (error) {
    console.error("GET EARN SUMMARY ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load Earn details." });
  }
};

// Returns only the authenticated user's ledger entries. Pagination is bounded to
// prevent unbounded database reads and metadata is reduced to safe display fields.
exports.getEarnHistory = async (req, res) => {
  try {
    const parsedPage = Number.parseInt(req.query.page, 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 100000) : 1;
    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 50) : 20;
    const userId = req.user._id;
    const filter = { userId };
    const [entries, total] = await Promise.all([
      EarnLedger.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      EarnLedger.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      entries: entries.map(entry => ({
        id: String(entry._id),
        type: entry.type,
        points: entry.points,
        day: entry.metadata && entry.metadata.day ? entry.metadata.day : null,
        createdAt: entry.createdAt
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    console.error("GET EARN HISTORY ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load Earn history." });
  }
};

exports.claimDailyCheckIn = async (req, res) => {
  try {
    const { key } = nigeriaDayWindow();
    const awarded = await recordReward({
      userId: req.user._id,
      type: "daily_checkin",
      points: earnPolicy.points.dailyCheckIn,
      idempotencyKey: "daily-checkin:" + req.user._id + ":" + key,
      metadata: { day: key, timezone: TIME_ZONE }
    });
    const points = await getBalance(req.user._id);
    return res.status(awarded ? 201 : 200).json({
      success: true,
      awarded,
      points,
      message: awarded ? "Daily check-in successful. 10 points added." : "You have already checked in today."
    });
  } catch (error) {
    console.error("DAILY CHECK-IN ERROR:", error);
    return res.status(500).json({ success: false, message: "Daily check-in could not be completed." });
  }
};

exports.syncAutomaticTasks = async (req, res) => {
  try {
    const tasks = await syncAutomaticCommunityTasks(req.user);
    tasks.push(await syncProfileCompletion(req.user));
    const points = await getBalance(req.user._id);
    return res.json({ success: true, tasks, points });
  } catch (error) {
    console.error("SYNC EARN TASKS ERROR:", error);
    return res.status(500).json({ success: false, message: "Automatic tasks could not be updated." });
  }
};

exports.getDailyQuiz = async (req, res) => {
  try {
    const { day, question } = getTodayQuiz();
    const attempt = await EarnQuizAttempt.findOne({ userId: req.user._id, day }).lean();
    return res.json({ success: true, day, question: { id: question.id, prompt: question.prompt, options: question.options }, answered: Boolean(attempt), correct: attempt ? Boolean(attempt.isCorrect) : null });
  } catch (error) {
    console.error("GET DAILY EARN QUIZ ERROR:", error);
    return res.status(500).json({ success: false, message: "Daily quiz is temporarily unavailable." });
  }
};
exports.submitDailyQuiz = async (req, res) => {
  try {
    const { day, question } = getTodayQuiz();
    const body = req.body || {};
    const questionId = typeof body.questionId === "string" ? body.questionId : "";
    const optionId = typeof body.optionId === "string" ? body.optionId : "";
    if (questionId !== question.id || !question.options.some(option => option.id === optionId)) return res.status(400).json({ success: false, message: "Please select a valid answer for today's question." });
    let attempt;
    try {
      attempt = await EarnQuizAttempt.create({ userId: req.user._id, day, questionId, optionId, isCorrect: optionId === question.correctOptionId });
    } catch (error) {
      if (error && error.code === 11000) return res.status(409).json({ success: false, message: "You have already answered today's quiz." });
      throw error;
    }
    if (!attempt.isCorrect) return res.json({ success: true, correct: false, awarded: false, points: await getBalance(req.user._id), message: "Not quite. Come back for tomorrow's quiz." });
    const awarded = await recordReward({ userId: req.user._id, type: "daily_quiz", points: 10, idempotencyKey: "daily-quiz:" + req.user._id + ":" + day, metadata: { day, questionId } });
    return res.json({ success: true, correct: true, awarded, points: await getBalance(req.user._id), message: awarded ? "Correct answer. 10 points added!" : "Today's quiz reward has already been recorded." });
  } catch (error) {
    console.error("SUBMIT DAILY EARN QUIZ ERROR:", error);
    return res.status(500).json({ success: false, message: "Your quiz answer could not be saved." });
  }
};
exports._test = { nigeriaDayKey, nigeriaDayWindow, recordReward, syncAutomaticCommunityTasks, syncProfileCompletion, getTodayQuiz };
