"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const controllerSource = fs.readFileSync(
  path.join(__dirname, "../controllers/goalController.js"),
  "utf8"
);

const OWNER_A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const OWNER_B = "bbbbbbbbbbbbbbbbbbbbbbbb";

function createHarness() {
  let nextId = 1;
  const goals = [];
  const milestones = [];
  const resources = [];
  const makeId = () => String(nextId++).padStart(24, "0");
  const same = (left, right) => String(left) === String(right);

  function matches(document, filter) {
    for (const [key, expected] of Object.entries(filter)) {
      if (expected && typeof expected === "object" && "$in" in expected) {
        if (!expected.$in.some(value => same(value, document[key]))) return false;
      } else if (expected && typeof expected === "object" && "$ne" in expected) {
        if (same(expected.$ne, document[key])) return false;
      } else if (!same(document[key], expected)) {
        return false;
      }
    }
    return true;
  }

  const Goal = {
    async create(data) {
      const document = {
        _id: makeId(),
        status: "active",
        description: "",
        visibility: "private",
        targetDate: null,
        completedAt: null,
        ...data,
        async save() { return this; }
      };
      goals.push(document);
      return document;
    },
    find(filter) {
      const rows = goals.filter(document => matches(document, filter));
      return {
        sort() { return this; },
        async lean() { return rows.map(document => ({ ...document })); }
      };
    },
    async findOne(filter) {
      return goals.find(document => matches(document, filter)) || null;
    },
    async findOneAndDelete(filter) {
      const index = goals.findIndex(document => matches(document, filter));
      return index < 0 ? null : goals.splice(index, 1)[0];
    }
  };

  const GoalMilestone = {
    async countDocuments(filter) {
      return milestones.filter(document => matches(document, filter)).length;
    },
    async create(data) {
      const document = {
        _id: makeId(),
        completedAt: null,
        ...data,
        async save() { return this; }
      };
      milestones.push(document);
      return document;
    },
    find(filter) {
      const rows = milestones.filter(document => matches(document, filter));
      return {
        sort() { return this; },
        async lean() { return rows.map(document => ({ ...document })); }
      };
    },
    async findOne(filter) {
      return milestones.find(document => matches(document, filter)) || null;
    },
    async deleteMany(filter) {
      const before = milestones.length;
      for (let index = milestones.length - 1; index >= 0; index--) {
        if (matches(milestones[index], filter)) milestones.splice(index, 1);
      }
      return { deletedCount: before - milestones.length };
    }
  };

  const GoalResource = {
    async findOneAndUpdate(filter, update) {
      let resource = resources.find(item => matches(item, filter));
      if (!resource) {
        resource = { _id: makeId(), ...update.$setOnInsert };
        resources.push(resource);
      }
      return resource;
    },
    find(filter) {
      const rows = resources.filter(item => matches(item, filter));
      return { sort() { return this; }, async lean() { return rows.map(item => ({ ...item })); } };
    },
    async findOneAndDelete(filter) {
      const index = resources.findIndex(item => matches(item, filter));
      return index < 0 ? null : resources.splice(index, 1)[0];
    }
  };
  const ContentModel = {
    findOne(filter) {
      return { async select() { return { _id: filter._id }; } };
    }
  };

  const mockRequire = name => {
    if (name === "mongoose") {
      return { Types: { ObjectId: { isValid: value => /^[a-f0-9]{24}$/i.test(String(value)) } } };
    }
    if (name === "../models/Goal") return Goal;
    if (name === "../models/GoalMilestone") return GoalMilestone;
    if (name === "../utils/parseGoalMilestones") return require("../utils/parseGoalMilestones");
    if (name === "../models/GoalResource") return GoalResource;
    if (name === "../models/Post" || name === "../models/ShortVideo") return ContentModel;
    throw new Error("Unexpected module requested by controller: " + name);
  };

  const controllerModule = { exports: {} };
  new Function("require", "module", "exports", controllerSource)(
    mockRequire,
    controllerModule,
    controllerModule.exports
  );

  return { controller: controllerModule.exports, goals, milestones, resources };
}

function makeResponse() {
  return {
    statusCode: 200,
    data: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return this; }
  };
}

test("creates a private goal owned by the authenticated user", async () => {
  const { controller, goals } = createHarness();
  const response = makeResponse();

  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "grow_business", title: "Grow my business" }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(goals.length, 1);
  assert.equal(String(goals[0].owner), OWNER_A);
  assert.equal(goals[0].visibility, "private");
});

test("rejects invalid category and non-string title", async () => {
  const { controller, goals } = createHarness();
  let response = makeResponse();

  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "invalid", title: "A valid title" }
  }, response);
  assert.equal(response.statusCode, 400);

  response = makeResponse();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "grow_business", title: 123 }
  }, response);
  assert.equal(response.statusCode, 400);
  assert.equal(goals.length, 0);
});

test("does not enable public goal visibility in the initial version", async () => {
  const { controller, goals } = createHarness();
  const response = makeResponse();

  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "career", title: "Build my career", visibility: "public" }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(goals.length, 0);
});

test("adds a milestone, toggles completion, and calculates progress", async () => {
  const { controller, goals, milestones } = createHarness();
  const created = makeResponse();

  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "learn_skill", title: "Learn a new skill" }
  }, created);
  const goalId = goals[0]._id;

  const added = makeResponse();
  await controller.addMilestone({
    user: { _id: OWNER_A },
    params: { goalId },
    body: { title: "Complete the first lesson" }
  }, added);
  assert.equal(added.statusCode, 201);
  const milestoneId = milestones[0]._id;

  const toggled = makeResponse();
  await controller.toggleMilestone({
    user: { _id: OWNER_A },
    params: { goalId, milestoneId }
  }, toggled);
  assert.equal(toggled.statusCode, 200);
  assert.ok(milestones[0].completedAt);

  const listed = makeResponse();
  await controller.listMyGoals({ user: { _id: OWNER_A } }, listed);
  assert.equal(listed.data.goals[0].progress, 100);
  assert.equal(listed.data.goals[0].totalMilestones, 1);
});

test("prevents another user from updating a goal", async () => {
  const { controller, goals } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "career", title: "Improve my career" }
  }, makeResponse());

  const response = makeResponse();
  await controller.updateGoal({
    user: { _id: OWNER_B },
    params: { goalId: goals[0]._id },
    body: { title: "Unauthorized edit" }
  }, response);

  assert.equal(response.statusCode, 404);
  assert.equal(goals[0].title, "Improve my career");
});

test("rejects adding a milestone to a completed goal", async () => {
  const { controller, goals } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "career", title: "Finish my career plan" }
  }, makeResponse());
  goals[0].status = "completed";

  const response = makeResponse();
  await controller.addMilestone({
    user: { _id: OWNER_A },
    params: { goalId: goals[0]._id },
    body: { title: "Add another step" }
  }, response);

  assert.equal(response.statusCode, 409);
});

test("deletes a goal and its milestones for the owner", async () => {
  const { controller, goals, milestones } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "grow_business", title: "Grow a small business" }
  }, makeResponse());
  const goalId = goals[0]._id;
  await controller.addMilestone({
    user: { _id: OWNER_A },
    params: { goalId },
    body: { title: "Find first customer" }
  }, makeResponse());

  const response = makeResponse();
  await controller.deleteGoal({
    user: { _id: OWNER_A },
    params: { goalId }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(goals.length, 0);
  assert.equal(milestones.length, 0);
});


test("turns explicitly numbered milestones in a new goal description into separate steps", async () => {
  const { controller, goals, milestones } = createHarness();
  const response = makeResponse();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: {
      category: "learn_skill",
      title: "Learn Web Development",
      description: "I want to improve my web development skills. Milestones: 1. Learn HTML basics 2. Learn CSS and responsive design 3. Learn JavaScript fundamentals 4. Build a small website 5. Test and publish the website"
    }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(goals.length, 1);
  assert.equal(milestones.length, 5);
  assert.deepEqual(milestones.map(item => item.title), [
    "Learn HTML basics",
    "Learn CSS and responsive design",
    "Learn JavaScript fundamentals",
    "Build a small website",
    "Test and publish the website"
  ]);
});

test("backfills numbered milestones for an existing goal with no structured steps", async () => {
  const { controller, goals, milestones } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: {
      category: "learn_skill",
      title: "Learn Web Development",
      description: "Milestones: 1. Learn HTML basics 2. Learn CSS 3. Build a website"
    }
  }, makeResponse());
  // Simulate a legacy goal whose description has a milestone list but no step documents.
  milestones.splice(0, milestones.length);
  const response = makeResponse();
  await controller.listMyGoals({ user: { _id: OWNER_A } }, response);

  assert.equal(response.data.goals[0].totalMilestones, 3);
  assert.equal(response.data.goals[0].progress, 0);
});

test("rejects malformed goal identifiers", async () => {
  const { controller } = createHarness();
  const response = makeResponse();

  await controller.updateGoal({
    user: { _id: OWNER_A },
    params: { goalId: "not-an-object-id" },
    body: { title: "Should fail" }
  }, response);

  assert.equal(response.statusCode, 400);
});


test("saves an approved public item to the owner's private goal shelf", async () => {
  const { controller, goals, resources } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_A },
    body: { category: "learn_skill", title: "Learn web development" }
  }, makeResponse());
  const response = makeResponse();
  await controller.saveGoalResource({
    user: { _id: OWNER_A },
    params: { goalId: goals[0]._id },
    body: { contentType: "post", contentId: "cccccccccccccccccccccccc" }
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(resources.length, 1);
  assert.equal(String(resources[0].owner), OWNER_A);
  assert.equal(String(resources[0].goal), String(goals[0]._id));
});

test("saves a safe external HTTPS source privately to the owner's goal", async () => {
  const { controller, goals, resources } = createHarness();
  await controller.createGoal({ user: { _id: OWNER_A }, body: { category: "grow_business", title: "Grow my business" } }, makeResponse());
  const response = makeResponse();
  await controller.saveGoalResource({
    user: { _id: OWNER_A }, params: { goalId: goals[0]._id },
    body: { contentType: "external", url: "https://example.com/business-guide", title: "Business guide", snippet: "A useful guide" }
  }, response);
  assert.equal(response.statusCode, 201);
  assert.equal(resources.length, 1);
  assert.equal(resources[0].contentType, "external");
  assert.equal(resources[0].externalUrl, "https://example.com/business-guide");
  assert.equal(String(resources[0].owner), OWNER_A);
});

test("rejects non-HTTPS external sources", async () => {
  const { controller, goals, resources } = createHarness();
  await controller.createGoal({ user: { _id: OWNER_A }, body: { category: "grow_business", title: "Grow my business" } }, makeResponse());
  const response = makeResponse();
  await controller.saveGoalResource({
    user: { _id: OWNER_A }, params: { goalId: goals[0]._id },
    body: { contentType: "external", url: "http://example.com/" }
  }, response);
  assert.equal(response.statusCode, 400);
  assert.equal(resources.length, 0);
});

test("prevents a user from saving content to another owner's goal", async () => {
  const { controller, goals, resources } = createHarness();
  await controller.createGoal({
    user: { _id: OWNER_B },
    body: { category: "career", title: "Find a new job" }
  }, makeResponse());
  const response = makeResponse();
  await controller.saveGoalResource({
    user: { _id: OWNER_A },
    params: { goalId: goals[0]._id },
    body: { contentType: "short", contentId: "cccccccccccccccccccccccc" }
  }, response);
  assert.equal(response.statusCode, 404);
  assert.equal(resources.length, 0);
});
