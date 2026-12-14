"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../controllers/earnController.js"), "utf8");

function loadController(overrides = {}) {
  const created = [];
  const ledger = {
    async create(entry) {
      if (created.some(item => item.idempotencyKey === entry.idempotencyKey)) {
        const error = new Error("duplicate");
        error.code = 11000;
        throw error;
      }
      created.push(entry);
      return entry;
    },
    async aggregate() { return [{ points: created.reduce((sum, item) => sum + item.points, 0) }]; },
    async exists(filter) {
      return created.some(item => item.userId === filter.userId && item.type === filter.type &&
        item.metadata.day === filter["metadata.day"]);
    },
    find(filter) {
      let offset = 0;
      let limit = 20;
      const query = {
        sort() { return this; },
        skip(value) { offset = value; return this; },
        limit(value) { limit = value; return this; },
        lean: async () => created.filter(item => item.userId === filter.userId)
          .slice().reverse().slice(offset, offset + limit)
      };
      return query;
    },
    async countDocuments(filter) {
      return created.filter(item => item.userId === filter.userId).length;
    }
  };
  const emptyQuery = { select() { return this; }, sort() { return this; }, lean: async () => null };
  const Post = { findOne: () => emptyQuery };
  const ShortVideo = { findOne: () => emptyQuery };
  const policy = { points: { dailyCheckIn: 10, communityTask: 50 } };
  const mockRequire = name => {
    if (name === "../models/EarnLedger") return overrides.EarnLedger || ledger;
    if (name === "../models/Post") return overrides.Post || Post;
    if (name === "../models/ShortVideo") return overrides.ShortVideo || ShortVideo;
    if (name === "../models/EarnQuizAttempt") return overrides.EarnQuizAttempt || { findOne: () => ({ lean: async () => null }), async create(entry) { return entry; } };
    if (name === "../config/dailyEarnQuiz") return [{ id: "q1", prompt: "Test question?", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctOptionId: "a" }];
    if (name === "../config/earnPolicy") return policy;
    throw new Error("Unexpected dependency: " + name);
  };
  const moduleObject = { exports: {} };
  new Function("require", "module", "exports", source)(mockRequire, moduleObject, moduleObject.exports);
  return { controller: moduleObject.exports, created };
}

function response() {
  return {
    statusCode: 200, data: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return this; }
  };
}

test("Nigeria day key uses Africa/Lagos calendar date", () => {
  const { controller } = loadController();
  assert.equal(controller._test.nigeriaDayKey(new Date("2026-12-13T23:30:00.000Z")), "2026-12-14");
});

test("Nigeria day window spans exactly one local calendar day", () => {
  const { controller } = loadController();
  const window = controller._test.nigeriaDayWindow(new Date("2026-12-13T12:00:00.000Z"));
  assert.equal(window.key, "2026-12-13");
  assert.equal(window.end.getTime() - window.start.getTime(), 86400000);
  assert.equal(window.start.toISOString(), "2026-12-12T23:00:00.000Z");
});

test("daily check-in credits 10 points once per user per Nigeria day", async () => {
  const { controller, created } = loadController();
  const res1 = response();
  await controller.claimDailyCheckIn({ user: { _id: "user-1" } }, res1);
  const res2 = response();
  await controller.claimDailyCheckIn({ user: { _id: "user-1" } }, res2);
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.data.awarded, true);
  assert.equal(res2.data.awarded, false);
  assert.equal(created.length, 1);
  assert.equal(created[0].points, 10);
});

test("summary reports points and check-in completion without changing Wallet", async () => {
  const { controller, created } = loadController();
  const user = { _id: "user-2" };
  const claim = response();
  await controller.claimDailyCheckIn({ user }, claim);
  const summary = response();
  await controller.getEarnSummary({ user }, summary);
  assert.equal(summary.data.success, true);
  assert.equal(summary.data.points, 10);
  assert.equal(summary.data.checkIn.completed, true);
  assert.equal(summary.data.coinConversion.enabled, false);
  assert.equal(created.length, 1);
});


test("automatic community tasks reward a published Post and an approved Short once per day", async () => {
  const userId = "user-3";
  const publishedPost = { _id: "post-1", moderationStatus: "pending" };
  const approvedShort = { _id: "short-1" };
  const query = item => ({ select() { return this; }, sort() { return this; }, lean: async () => item });
  let postFilter;
  const Post = { findOne: filter => { postFilter = filter; return query(publishedPost); } };
  const ShortVideo = { findOne: () => query(approvedShort) };
  const { controller, created } = loadController({ Post, ShortVideo });
  const tasks = await controller._test.syncAutomaticCommunityTasks({ _id: userId });
  assert.equal(tasks.length, 2);
  assert.equal(tasks.every(task => task.status === "completed"), true);
  assert.deepEqual(postFilter.moderationStatus, { $nin: ["rejected", "removed"] });
  assert.equal(tasks[0].title, "Publish a Post");
  assert.equal(created.length, 2);
  assert.deepEqual(created.map(item => item.points), [50, 50]);
  assert.equal(created[0].type, "community_post");
  assert.equal(created[1].type, "community_short");
  const secondRun = await controller._test.syncAutomaticCommunityTasks({ _id: userId });
  assert.equal(secondRun.every(task => task.status === "already_completed"), true);
  assert.equal(created.length, 2);
});


test("Earn history returns only the signed-in user's entries with bounded pagination", async () => {
  const { controller, created } = loadController();
  await controller._test.recordReward({
    userId: "user-history", type: "daily_checkin", points: 10,
    idempotencyKey: "history-1", metadata: { day: "2026-12-14" }
  });
  await controller._test.recordReward({
    userId: "another-user", type: "daily_checkin", points: 10,
    idempotencyKey: "history-2", metadata: { day: "2026-12-14" }
  });
  const res = response();
  await controller.getEarnHistory({
    user: { _id: "user-history" },
    query: { page: "1", limit: "500" }
  }, res);
  assert.equal(res.data.success, true);
  assert.equal(res.data.entries.length, 1);
  assert.equal(res.data.entries[0].type, "daily_checkin");
  assert.equal(res.data.entries[0].points, 10);
  assert.equal(res.data.pagination.limit, 50);
  assert.equal(res.data.pagination.total, 1);
  assert.equal(created.length, 2);
});

test("Earn history defaults invalid pagination values safely", async () => {
  const { controller } = loadController();
  const res = response();
  await controller.getEarnHistory({
    user: { _id: "user-empty" },
    query: { page: "-4", limit: "0" }
  }, res);
  assert.equal(res.data.pagination.page, 1);
  assert.equal(res.data.pagination.limit, 20);
});

test("profile completion awards 30 points once only after names, bio and custom avatar exist", async () => {
  const { controller, created } = loadController();
  const user = { _id: "profile-user", firstName: "Ada", lastName: "Okafor", bio: "A complete profile biography.", avatar: "/uploads/avatar.jpg" };
  const first = await controller._test.syncProfileCompletion(user);
  const second = await controller._test.syncProfileCompletion(user);
  assert.equal(first.status, "completed");
  assert.equal(second.status, "completed");
  assert.equal(created.filter(entry => entry.type === "profile_completion").length, 1);
  assert.equal(created.find(entry => entry.type === "profile_completion").points, 30);
});

test("profile completion does not reward a default avatar or short bio", async () => {
  const { controller, created } = loadController();
  const result = await controller._test.syncProfileCompletion({ _id: "incomplete-user", firstName: "Ada", lastName: "Okafor", bio: "Hi", avatar: "/images/default.png" });
  assert.equal(result.status, "in_progress");
  assert.equal(created.length, 0);
});

test("daily quiz returns 10 points for a correct server-validated answer", async () => {
  const { controller, created } = loadController();
  const res = response();
  await controller.submitDailyQuiz({ user: { _id: "quiz-user" }, body: { questionId: "q1", optionId: "a" } }, res);
  assert.equal(res.data.success, true);
  assert.equal(res.data.correct, true);
  assert.equal(res.data.awarded, true);
  assert.equal(res.data.points, 10);
  assert.equal(created.length, 1);
  assert.equal(created[0].type, "daily_quiz");
  assert.equal(created[0].points, 10);
});

test("daily quiz rejects an unknown question or option without awarding points", async () => {
  const { controller, created } = loadController();
  const res = response();
  await controller.submitDailyQuiz({ user: { _id: "quiz-user" }, body: { questionId: "other", optionId: "a" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(created.length, 0);
});
